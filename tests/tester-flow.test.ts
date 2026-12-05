import assert from "node:assert/strict";
import { after, test } from "node:test";
import { db } from "../src/lib/db";
import { respond, sessionSummary, testerNext, testingInclude } from "../src/lib/testing";
import { createTesterFixture, removeTesterFixture } from "./helpers/tester-fixture";
import { requireQaDatabase } from "./helpers/qa-guard";

requireQaDatabase();

after(async () => { await db.$disconnect(); });

test("pilihan seri melanjutkan seluruh pasangan sampai batas undangan selesai", async t => {
  const fixture = await createTesterFixture();
  t.after(() => removeTesterFixture(fixture));
  const token = fixture.tokens[0];
  let state = await testerNext(token);
  for (let completed = 0; completed < 3; completed++) {
    assert.equal(state.status, "pair");
    if (state.status !== "pair") throw new Error("Pasangan tidak tersedia");
    assert.equal(state.progress.completed, completed);
    assert.deepEqual(Object.keys(state).sort(), ["pair", "progress", "status"]);
    assert.deepEqual(Object.keys(state.pair).sort(), ["firstCode", "id", "secondCode"]);
    const assignmentId = state.pair.id;
    state = await respond(token, assignmentId, "TIE");
    await assert.rejects(respond(token, assignmentId, "TIE"), /sudah tersimpan/);
  }
  assert.equal(state.status, "complete");
  assert.deepEqual(await testerNext(token), state);
  assert.deepEqual(state.progress, { completed: 3, total: 3 });
  const summary = sessionSummary(await db.testSession.findUniqueOrThrow({ where: { id: fixture.session.id }, include: testingInclude }));
  assert.equal(summary.ties, 3);
  assert.equal(summary.abstained, 0);
  assert.equal(summary.valid, 3);
});

test("tidak bisa menilai langsung menghentikan undangan dan membebaskan reservasi yang belum dijawab", async t => {
  const fixture = await createTesterFixture();
  t.after(() => removeTesterFixture(fixture));
  const token = fixture.tokens[0];
  const current = await testerNext(token);
  if (current.status !== "pair") throw new Error("Pasangan tidak tersedia");
  const currentAssignment = await db.pairAssignment.findUniqueOrThrow({ where: { id: current.pair.id } });
  const otherPair = fixture.pairs.find(pair => pair.id !== currentAssignment.pairId)!;
  const pending = await db.pairAssignment.create({ data: { inviteId: fixture.invites[0].id, pairId: otherPair.id,
    roundId: fixture.round.id, firstId: otherPair.sampleAId, secondId: otherPair.sampleBId } });
  const stopped = await respond(token, current.pair.id, "ABSTAIN");
  assert.equal(stopped.status, "ineligible");
  assert.deepEqual(stopped.progress, { completed: 1, total: 3 });
  assert.deepEqual(await testerNext(token), stopped, "Stop survives refresh");
  await assert.rejects(respond(token, pending.id, "FIRST"), /sudah dihentikan/);
  assert.equal(await db.pairAssignment.count({ where: { inviteId: fixture.invites[0].id } }), 2, "No further assignment is allocated");
  assert.equal(await db.testResponse.count({ where: { assignment: { inviteId: fixture.invites[0].id } } }), 1);
  assert.ok(await db.pairAssignment.findUnique({ where: { id: pending.id } }), "Reservation history is preserved");
  const summary = sessionSummary(await db.testSession.findUniqueOrThrow({ where: { id: fixture.session.id }, include: testingInclude }));
  assert.equal(summary.abstained, 1);
  assert.equal(summary.valid, 0);
  assert.equal(summary.available, 5, "Unanswered stopped reservation no longer occupies quota");
  assert.equal(summary.rounds[0].pairs.find(pair => pair.sampleAId === otherPair.sampleAId && pair.sampleBId === otherPair.sampleBId)!.assigned, 0);

  await db.testerInvite.update({ where: { id: fixture.invites[0].id }, data: { limit: 1 } });
  assert.equal((await testerNext(token)).status, "ineligible", "Abstention on final comparison never shows the completed message");
  const another = await testerNext(fixture.tokens[1]);
  assert.equal(another.status, "pair", "Other testers can continue");
});

test("pengiriman bersamaan hanya mencatat satu jawaban tidak bisa menilai", async t => {
  const fixture = await createTesterFixture();
  t.after(() => removeTesterFixture(fixture));
  const state = await testerNext(fixture.tokens[0]);
  if (state.status !== "pair") throw new Error("Pasangan tidak tersedia");
  const results = await Promise.allSettled([1, 2].map(() => respond(fixture.tokens[0], state.pair.id, "ABSTAIN")));
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected").length, 1);
  assert.equal((await testerNext(fixture.tokens[0])).status, "ineligible");
  assert.equal(await db.pairAssignment.count({ where: { inviteId: fixture.invites[0].id } }), 1);
});

test("seri lalu tidak bisa menilai berhenti tanpa melanjutkan sisa pasangan", async t => {
  const fixture = await createTesterFixture();
  t.after(() => removeTesterFixture(fixture));
  const token = fixture.tokens[0];
  const first = await testerNext(token);
  if (first.status !== "pair") throw new Error("Pasangan tidak tersedia");
  const next = await respond(token, first.pair.id, "TIE");
  assert.equal(next.status, "pair");
  if (next.status !== "pair") throw new Error("Seri harus melanjutkan pengujian");
  const stopped = await respond(token, next.pair.id, "ABSTAIN");
  assert.equal(stopped.status, "ineligible");
  assert.deepEqual(stopped.progress, { completed: 2, total: 3 });
  assert.deepEqual(await testerNext(token), stopped);
  assert.equal(await db.pairAssignment.count({ where: { inviteId: fixture.invites[0].id } }), 2);
  const summary = sessionSummary(await db.testSession.findUniqueOrThrow({ where: { id: fixture.session.id }, include: testingInclude }));
  assert.equal(summary.ties, 1);
  assert.equal(summary.valid, 1);
  assert.equal(summary.abstained, 1);
});
