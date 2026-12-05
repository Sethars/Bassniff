import assert from "node:assert/strict";

export function requireQaDatabase() {
  const database = new URL(process.env.DATABASE_URL ?? "postgresql://invalid/unknown");
  assert.match(database.pathname, /_qa(?:_|$)/, "Gunakan database terpisah bernama dengan sufiks _qa atau _qa_... untuk tes integrasi.");
  const server = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3100");
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(server.hostname), "Tes integrasi ini khusus server lokal.");
}
