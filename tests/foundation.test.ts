import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout } from "node:timers/promises";
import { requireQaDatabase } from "./helpers/qa-guard";

requireQaDatabase();

const base = (process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3100").replace(/\/$/, "");
const password = process.env.DEMO_PASSWORD;
assert.ok(password, "Isi DEMO_PASSWORD dan jalankan seed demo sebelum tes.");

async function request(path: string, cookie?: string, body?: unknown) {
  return fetch(base + path, { method: body ? "POST" : "GET", redirect: "manual",
    headers: { ...(cookie ? { cookie } : {}), ...(body ? { origin: base, "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function login(email: string) {
  const credentials = { email, password };
  let res = await request("/api/auth/sign-in/email", undefined, credentials);
  if (res.status === 429) {
    // All demo accounts share a localhost rate-limit bucket in the production build.
    const retryAfter = Number(res.headers.get("x-retry-after"));
    assert.ok(retryAfter >= 1 && retryAfter <= 10, "Jeda login di luar batas yang diharapkan.");
    await setTimeout(retryAfter * 1000 + 100);
    res = await request("/api/auth/sign-in/email", undefined, credentials);
  }
  assert.equal(res.status, 200);
  assert.ok(res.headers.getSetCookie().some(cookie => /;\s*httponly\b/i.test(cookie)));
  return res.headers.getSetCookie().map(cookie => cookie.split(";")[0]).join("; ");
}
async function json<T>(response: Response, status = 200): Promise<T> {
  const body = await response.text();
  assert.equal(response.status, status, body.slice(0, 400));
  return JSON.parse(body);
}

test("Login dan cakupan peran serta workspace diperiksa juga pada URL/API langsung", async () => {
  const denied = await request("/api/auth/sign-in/email", undefined, { email: "owner@bassniff.test", password: "Salah-kredensial!" });
  assert.ok([400, 401].includes(denied.status));
  assert.equal((await request("/api/staff/data")).status, 401);
  const owner = await login("owner@bassniff.test");
  const perfumer = await login("perfumer@bassniff.test");
  const external = await login("external@bassniff.test");

  const landing = await request("/staff", owner);
  assert.match(landing.headers.get("location") ?? "", /view=overview/);
  const perfumerLanding = await request("/staff", perfumer);
  assert.match(perfumerLanding.headers.get("location") ?? "", /view=rd/);

  const { projects } = await json<{ projects: { id: string }[] }>(await request("/api/staff/data", perfumer));
  assert.deepEqual(projects.map(project => project.id), ["demo-senja"]);
  assert.equal((await request("/api/staff/data?project=demo-unassigned", perfumer)).status, 404);
  assert.equal((await request("/staff?view=rd&project=demo-unassigned", perfumer)).status, 404);
  assert.equal((await request("/api/staff/data?view=catalog", perfumer)).status, 403);
  assert.equal((await request("/api/staff/invite-perfumer", perfumer, { email: "blocked@bassniff.test" })).status, 403);
  assert.equal((await request("/api/staff/data?project=demo-private", owner)).status, 404);
  assert.equal((await request("/api/staff/data?workspace=demo-external", owner)).status, 403);
  assert.equal((await request("/api/staff/data?project=demo-senja", external)).status, 404);
  const { catalog } = await json<{ catalog: unknown[] }>(await request("/api/staff/data?view=catalog", owner));
  assert.ok(catalog.length >= 1);
  assert.equal((await request("/api/owner/market", owner)).status, 200);
  assert.equal((await request("/api/owner/market", perfumer)).status, 403);
  assert.equal((await request("/staff?view=instagram", perfumer)).status, 404);
  assert.equal((await request("/api/tester/demo", owner)).status, 404);
  assert.equal((await request("/staff?view=projects", owner)).status, 200);
  assert.equal((await request("/api/auth/sign-out", owner, {})).status, 200);
  assert.equal((await request("/api/staff/data", owner)).status, 401);
});

test("Pendaftaran Owner membuat workspace terpisah dan undangan Perfumer hanya bisa dipakai sekali", async () => {
  const id = randomUUID().slice(0, 8);
  const email = `qa-owner-${id}@bassniff.test`;
  const perfumerEmail = `qa-perfumer-${id}@bassniff.test`;
  const ownerPayload = { kind: "owner", name: "Owner Simulasi", workspaceName: "Workspace QA " + id, email, password };
  assert.equal((await request("/api/account/register", undefined, ownerPayload)).status, 201);
  assert.equal((await request("/api/account/register", undefined, ownerPayload)).status, 409);
  const owner = await login(email);
  assert.equal((await request("/api/staff/data?project=demo-senja", owner)).status, 404);
  const invitation = await json<{ path: string }>(await request("/api/staff/invite-perfumer", owner, { email: perfumerEmail }), 201);
  assert.equal((await request(invitation.path)).status, 200);
  const token = invitation.path.split("/").at(-1);
  const form = { kind: "perfumer", name: "Perfumer Simulasi", token, password };
  const results = await Promise.all(Array.from({ length: 2 }, () => request("/api/account/register", undefined, form)));
  assert.deepEqual(results.map(result => result.status).sort(), [201, 404]);
  const perfumer = await login(perfumerEmail);
  const data = await json<{ user: { role: string; workspaceName: string } }>(await request("/api/staff/data", perfumer));
  assert.equal(data.user.role, "PERFUMER");
  assert.equal(data.user.workspaceName, ownerPayload.workspaceName);
});
