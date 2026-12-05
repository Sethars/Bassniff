import { Prisma, Role } from "@prisma/client";
import { auth } from "./auth";
import { db } from "./db";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export type Actor = { userId: string; name: string; workspaceId: string; workspaceName: string; demo: boolean; role: Role };
export async function actor(headers: Headers, workspaceId?: string): Promise<Actor> {
  const session = await auth.api.getSession({ headers });
  if (!session) throw new HttpError(401, "Silakan masuk sebagai staf.");
  const membership = await db.workspaceMembership.findFirst({
    where: { userId: session.user.id, ...(workspaceId ? { workspaceId } : {}) },
    orderBy: [{ role: "asc" }, { workspaceId: "asc" }], include: { workspace: true },
  });
  if (!membership) throw new HttpError(403, "Anda tidak punya akses ke workspace ini.");
  return { userId: session.user.id, name: session.user.name, workspaceId: membership.workspaceId,
    role: membership.role, workspaceName: membership.workspace.name, demo: membership.workspace.demo };
}
export function projectsFor(user: Actor): Prisma.ProjectWhereInput {
  return { workspaceId: user.workspaceId, ...(user.role === "PERFUMER" ? { assignments: { some: { userId: user.userId } } } : {}) };
}
export function needOwner(user: Actor) {
  if (user.role !== "OWNER") throw new HttpError(403, "Tindakan ini khusus Brand Owner.");
}
export function missing(message = "Data tidak ditemukan dalam ruang lingkup Anda."): never {
  throw new HttpError(404, message);
}
export function invalid(message: string): never { throw new HttpError(400, message); }
export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin && origin !== process.env.BETTER_AUTH_URL) {
    throw new HttpError(403, "Asal permintaan tidak diizinkan.");
  }
}
