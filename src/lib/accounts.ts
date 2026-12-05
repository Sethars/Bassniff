import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { HttpError, missing } from "./access";
import { db } from "./db";
const newToken = () => randomBytes(32).toString("base64url");
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

const inviteToken = z.string().regex(/^[\w-]{43}$/);
const name = z.string().trim().min(2, "Nama minimal dua karakter.").max(100);
const emailAddress = z.string().trim().max(254).toLowerCase().pipe(z.email("Masukkan email yang valid."));
const password = z.string().min(10, "Password minimal 10 karakter.").max(128);
const registration = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("owner"), name, email: emailAddress, workspaceName: name, password }),
  z.object({ kind: z.literal("perfumer"), name, token: inviteToken, password }),
]);

export async function issuePerfumerInvite(tx: Prisma.TransactionClient, workspaceId: string, payload: unknown) {
  const { email } = z.object({ email: emailAddress }).parse(payload);
  if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new HttpError(409, "Email ini sudah terdaftar. Gunakan alamat email Perfumer yang belum memiliki akun.");
  }
  const token = newToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await tx.perfumerInvite.create({ data: { workspaceId, email, tokenHash: tokenHash(token), expiresAt } });
  return { path: "/daftar/perfumer/" + token };
}

function validInvite(token: string) {
  return { tokenHash: tokenHash(token), usedAt: null, expiresAt: { gt: new Date() } };
}

export async function perfumerInvitePreview(token: string) {
  if (!inviteToken.safeParse(token).success) return null;
  return db.perfumerInvite.findFirst({
    where: validInvite(token),
    select: { email: true, workspace: { select: { name: true } } },
  });
}

export async function registerAccount(payload: unknown) {
  const input = registration.parse(payload);
  const userId = randomUUID();
  const credential = { id: randomUUID(), accountId: userId, providerId: "credential", password: await hashPassword(input.password) };

  try {
    return await db.$transaction(async tx => {
      let workspaceId: string;
      let email: string;
      if (input.kind === "owner") {
        email = input.email;
        const workspace = await tx.workspace.create({ data: { name: input.workspaceName }, select: { id: true } });
        workspaceId = workspace.id;
      } else {
        const criteria = validInvite(input.token);
        const invite = await tx.perfumerInvite.findFirst({ where: criteria, select: { id: true, email: true, workspaceId: true } });
        if (!invite) return missing("Undangan tidak berlaku, sudah dipakai, atau kedaluwarsa.");
        const claim = await tx.perfumerInvite.updateMany({ where: { ...validInvite(input.token), id: invite.id }, data: { usedAt: new Date() } });
        if (!claim.count) return missing("Undangan tidak berlaku, sudah dipakai, atau kedaluwarsa.");
        workspaceId = invite.workspaceId;
        email = invite.email;
      }
      return tx.user.create({ data: {
        id: userId, name: input.name, email, emailVerified: false,
        accounts: { create: credential },
        memberships: { create: { workspaceId, role: input.kind === "owner" ? "OWNER" : "PERFUMER" } },
      }, select: { email: true } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "Email ini sudah terdaftar. Silakan masuk dengan akun tersebut.");
    }
    throw error;
  }
}
