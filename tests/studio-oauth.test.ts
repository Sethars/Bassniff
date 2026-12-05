import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { actor, HttpError } from "../src/lib/access";
import { db } from "../src/lib/db";
import { completeInstagram, connectInstagram, instagramSetup } from "../src/lib/instagram-meta";
import { signInQa } from "./helpers/qa-login";

assert.match(new URL(process.env.DATABASE_URL!).pathname,/_qa(?:_|$)/);
test("OAuth state is single use and tied to Owner session and workspace; tokens are encrypted",async t=>{
  const oldFetch=globalThis.fetch;
  const names=["INSTAGRAM_APP_ID","INSTAGRAM_APP_SECRET","INSTAGRAM_REDIRECT_URI","INSTAGRAM_TOKEN_KEY"];
  const prior=names.map(n=>process.env[n]);
  const cleanup={workspaceId:""};
  t.after(async()=>{
    globalThis.fetch=oldFetch;names.forEach((n,i)=>{if(prior[i]===undefined)delete process.env[n];else process.env[n]=prior[i];});
    if(cleanup.workspaceId) {await db.instagramAccount.deleteMany({where:{workspaceId:cleanup.workspaceId,mode:"LIVE"}});await db.instagramOAuthState.deleteMany({where:{workspaceId:cleanup.workspaceId}});}
    await db.$disconnect();
  });
  async function login() {
    const res=await signInQa("owner@bassniff.test");
    assert.equal(res.status,200);return new Headers({cookie:res.headers.getSetCookie().map(s=>s.split(";")[0]).join("; ")});
  }
  const headers=await login(),otherHeaders=await login(),owner=await actor(headers),workspaceId=owner.workspaceId;cleanup.workspaceId=workspaceId;
  // Do not replace a pre-existing test connection.
  assert.equal(await db.instagramAccount.count({where:{workspaceId,mode:"LIVE"}}),0);
  process.env.INSTAGRAM_APP_ID="123456";process.env.INSTAGRAM_APP_SECRET="fixture-secret";
  process.env.INSTAGRAM_REDIRECT_URI="https://bassniff.example/api/instagram/callback";
  process.env.INSTAGRAM_TOKEN_KEY=randomBytes(32).toString("base64");assert.equal(instagramSetup().oauthConfigured,true);
  const url=new URL(await connectInstagram(owner,"demo-senja",headers)),state=url.searchParams.get("state")!;
  assert.equal(url.searchParams.get("scope"),"instagram_business_basic,instagram_business_content_publish");
  let remoteCalls=0;
  globalThis.fetch=async()=>{remoteCalls++;throw new Error("Remote must not be called for invalid state");};
  await assert.rejects(completeInstagram(owner,state,"fixture-code",otherHeaders),/kedaluwarsa|dipakai/);
  await assert.rejects(completeInstagram({...owner,workspaceId:"another-workspace"},state,"fixture-code",headers),/kedaluwarsa|dipakai/);
  await assert.rejects(completeInstagram({...owner,role:"PERFUMER"},state,"fixture-code",headers),(e:unknown)=>e instanceof HttpError&&e.status===403);
  assert.equal(remoteCalls,0);
  globalThis.fetch=async input=>{
    remoteCalls++;
    const url=String(input);
    if(url.startsWith("https://api.instagram.com/oauth/access_token")) return Response.json({access_token:"fixture-short",permissions:["instagram_business_basic","instagram_business_content_publish"]});
    if(url.startsWith("https://graph.instagram.com/access_token")) return Response.json({access_token:"fixture-long-private",expires_in:3600});
    return Response.json({user_id:"123",username:"qa_professional"});
  };
  assert.equal(await completeInstagram(owner,state,"fixture-code",headers),"demo-senja");assert.equal(remoteCalls,3);
  const account=await db.instagramAccount.findUniqueOrThrow({where:{workspaceId_mode:{workspaceId,mode:"LIVE"}}});
  assert.ok(account.tokenCipher);assert.ok(!account.tokenCipher.includes("fixture-long-private"));assert.equal(account.tokenCipher.split(".").length,4);
  await assert.rejects(completeInstagram(owner,state,"fixture-code",headers),/kedaluwarsa|dipakai/);assert.equal(remoteCalls,3);
  process.env.INSTAGRAM_TOKEN_KEY="not-base64";assert.equal(instagramSetup().oauthConfigured,false);
});
