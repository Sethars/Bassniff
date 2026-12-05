import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { requireQaDatabase } from "./qa-guard";

export async function signInQa(email:string,password=process.env.DEMO_PASSWORD) {
  requireQaDatabase();
  assert.ok(password,"Isi DEMO_PASSWORD lokal sebelum tes.");
  const base=process.env.BETTER_AUTH_URL!;
  for(let attempt=0;attempt<3;attempt++) {
    const response=await fetch(base+"/api/auth/sign-in/email",{method:"POST",headers:{origin:base,"Content-Type":"application/json"},body:JSON.stringify({email,password})});
    if(response.status!==429 || attempt===2) return response;
    const seconds=Number(response.headers.get("x-retry-after")??10);
    assert.ok(seconds>=1&&seconds<=10,"Jeda login QA di luar batas yang diharapkan.");
    await wait(seconds*1000+150);
  }
  throw new Error("Login QA belum berhasil.");
}
