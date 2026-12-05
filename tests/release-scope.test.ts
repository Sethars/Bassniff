import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

test("complete release contains Market and Studio with private configuration kept server-side",()=>{
  const manifest=JSON.parse(readFileSync("package.json","utf8"));
  assert.ok(manifest.scripts["market:worker"]);assert.ok(manifest.scripts["test:studio"]);assert.ok(manifest.dependencies.sharp);
  for(const file of ["src/lib/instagram-studio.ts","src/lib/studio-images.ts","src/lib/market-refresh.ts",
    "prisma/migrations/20261205000006_market_studio/migration.sql","prisma/migrations/20261205000007_studio_providers/migration.sql"])
    assert.ok(existsSync(file),file);
  const env=readFileSync(".env.example","utf8");
  for(const key of ["DEMO_PASSWORD","GEMINI_API_KEY","CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","INSTAGRAM_APP_SECRET","INSTAGRAM_TOKEN_KEY"])
    assert.match(env,new RegExp("^"+key+"=$","m"));
  assert.match(env,/^INSTAGRAM_ALLOW_PUBLISH=false$/m);
  assert.doesNotMatch(readFileSync("src/components/login.tsx","utf8"),/Bassniff-demo-2026!/);
});
