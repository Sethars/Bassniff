import { hashPassword } from "better-auth/crypto";
import { db } from "../src/lib/db";

async function seed() {
  if (process.env.DEMO_MODE !== "true") throw new Error("Aktifkan DEMO_MODE khusus pada database demo.");
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 10) throw new Error("Isi DEMO_PASSWORD lokal dengan minimal 10 karakter.");
  const hashed = await hashPassword(password);

  await db.$transaction(async tx => {
    const accounts = [
      { id: "demo-owner", email: "owner@bassniff.test", name: "Nadia Demo", workspaceId: "demo-bassniff", role: "OWNER" },
      { id: "demo-perfumer", email: "perfumer@bassniff.test", name: "Raka Demo", workspaceId: "demo-bassniff", role: "PERFUMER" },
      { id: "demo-outsider", email: "external@bassniff.test", name: "Pemilik Demo", workspaceId: "demo-external", role: "OWNER" },
    ] as const;
    for (const data of [
      { id: "demo-bassniff", name: "Studio Senja", demo: true },
      { id: "demo-external", name: "Studio Pembanding", demo: true },
    ]) await tx.workspace.upsert({ where: { id: data.id }, create: data, update: {} });
    for (const user of accounts) {
      await tx.user.upsert({ where: { id: user.id }, update: {}, create: {
        id: user.id, email: user.email, name: user.name, emailVerified: true,
        memberships: { create: { workspaceId: user.workspaceId, role: user.role } },
        accounts: { create: { id: user.id + "-credential", providerId: "credential", accountId: user.id, password: hashed } },
      } });
    }
    const defaults = { concept: "Aroma segar berlapis kayu lembut.", segment: "Pengguna parfum harian", priorities: "Karakter aroma bersih",
      budget: 22_000, bottleGrams: 30, batchGrams: 120 };
    for (const data of [
      { id: "demo-senja", workspaceId: "demo-bassniff", name: "Koleksi Senja Nusantara" },
      { id: "demo-unassigned", workspaceId: "demo-bassniff", name: "Proyek Belum Ditugaskan" },
      { id: "demo-private", workspaceId: "demo-external", name: "Koleksi Workspace Lain" },
    ]) await tx.project.upsert({ where: { id: data.id }, update: {}, create: { ...defaults, ...data } });
    await tx.projectAssignment.upsert({ where: { projectId_userId: { projectId: "demo-senja", userId: "demo-perfumer" } },
      update: {}, create: { projectId: "demo-senja", userId: "demo-perfumer" } });
    await tx.material.upsert({ where: { id: "demo-material-0" }, update: {}, create: {
      id: "demo-material-0", workspaceId: "demo-bassniff", name: "Bahan contoh simulasi", family: "Woody",
      pricePerKg: 75_000, stockGrams: 300, maxBps: 2000, tags: [],
    } });
  });
  console.log("Data workspace demo siap.");
}

seed().catch(error => {
  console.error(error instanceof Error ? error.message : "Seed gagal.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
