import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

test("rilis R&D tidak memuat runtime, migrasi, menu, atau dependency langsung tahap 20.00", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  assert.ok(!manifest.scripts["market:worker"]);
  assert.ok(!manifest.scripts["test:studio"]);
  assert.ok(!manifest.dependencies.sharp);
  for (const path of ["src/app/api/owner", "src/app/api/instagram", "src/lib/market-refresh.ts", "src/lib/instagram-studio.ts",
    "src/components/market-view.tsx", "src/components/instagram-view.tsx", "scripts/market-worker.ts",
    "prisma/migrations/20261205000006_market_studio"]) assert.equal(existsSync(path), false, path);
  for (const path of ["prisma/schema.prisma", "src/components/staff-app.tsx", "src/components/owner-views.tsx", "src/components/research.tsx", "src/lib/staff.ts", ".env.example"]) {
    assert.doesNotMatch(readFileSync(path, "utf8"), /MarketIntelligence|MarketMode|MarketReference|marketProfile|Instagram|INSTAGRAM_|GNEWS_|TIKTOK_|YOUTUBE_|market:worker/i, path);
  }
});
