import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { automaticCaption, composeCaption, hasUnsupportedClaim, localCaption } from "../src/lib/instagram-caption";
import { decodeProviderImage, generateCloudflarePhoto, ImageProviderError, normalizeFeedImage, prepareBottleReference } from "../src/lib/studio-images";

test("Cloudflare multipart, reference bounds, strict Base64 and actionable failures", async t=>{
  const prior={fetch:globalThis.fetch,account:process.env.CLOUDFLARE_ACCOUNT_ID,token:process.env.CLOUDFLARE_API_TOKEN};
  t.after(()=>{globalThis.fetch=prior.fetch;for(const [name,value] of [["CLOUDFLARE_ACCOUNT_ID",prior.account],["CLOUDFLARE_API_TOKEN",prior.token]]) {
    if(value===undefined) delete process.env[name!];else process.env[name!]=value;
  }});
  process.env.CLOUDFLARE_ACCOUNT_ID="a".repeat(32);process.env.CLOUDFLARE_API_TOKEN="fixture-token";
  const original=await sharp({create:{width:1000,height:1600,channels:3,background:"#587f95"}}).png().toBuffer();
  const prepared=await prepareBottleReference(original);
  assert.deepEqual(Buffer.from(prepared.original),original);
  const ref=await sharp(prepared.reference).metadata();
  assert.ok(ref.width!<512&&ref.height!<512);assert.equal(ref.format,"jpeg");
  globalThis.fetch=async(input,init)=>{
    assert.match(String(input),/\/ai\/run\/@cf\/black-forest-labs\/flux-2-klein-9b$/);
    assert.equal(new Headers(init?.headers).get("authorization"),"Bearer fixture-token");
    assert.ok(init?.body instanceof FormData);
    const form=init.body;assert.equal(form.get("width"),"1024");assert.equal(form.get("height"),"1280");
    assert.equal(form.get("steps"),null);assert.equal(form.get("prompt"),"Synthetic perfume concept");
    const image=form.get("input_image_0");assert.ok(image instanceof File);
    const meta=await sharp(Buffer.from(await image.arrayBuffer())).metadata();assert.ok(meta.width!<512&&meta.height!<512);
    return Response.json({success:true,result:{image:original.toString("base64")}});
  };
  assert.deepEqual(await generateCloudflarePhoto("Synthetic perfume concept",original),original);
  const output=await normalizeFeedImage(original),meta=await sharp(output).metadata();
  assert.equal(meta.width,1080);assert.equal(meta.height,1350);assert.equal(meta.format,"jpeg");
  for(const input of [undefined,"","AAAA===","%%invalid%%","YQ=","YQ==\n","YR=="]) assert.throws(()=>decodeProviderImage(input),ImageProviderError);
  assert.deepEqual(decodeProviderImage("YQ=="),Buffer.from("a"));
  await assert.rejects(normalizeFeedImage(Buffer.from("not an image")));
  for(const [status,code] of [[401,"IMAGE_AUTH"],[403,"IMAGE_AUTH"],[402,"IMAGE_QUOTA"],[429,"IMAGE_QUOTA"],[503,"IMAGE_TEMPORARY"],[400,"IMAGE_REQUEST_FAILED"]] as const) {
    globalThis.fetch=async()=>Response.json({success:false,errors:[{code:1000,message:"private-provider-detail"}]},{status});
    await assert.rejects(generateCloudflarePhoto("fixture"),(e:unknown)=>e instanceof ImageProviderError && e.code===code && !e.message.includes("private-provider-detail"));
  }
  globalThis.fetch=async()=>Response.json({success:true,result:{}});
  await assert.rejects(generateCloudflarePhoto("fixture"),(e:unknown)=>e instanceof ImageProviderError&&e.code==="IMAGE_EMPTY_RESPONSE");
  globalThis.fetch=async()=>{throw new Error("private transport detail");};
  await assert.rejects(generateCloudflarePhoto("fixture"),(e:unknown)=>e instanceof ImageProviderError&&e.code==="IMAGE_TEMPORARY"&&!e.message.includes("private transport"));
  delete process.env.CLOUDFLARE_API_TOKEN;
  await assert.rejects(generateCloudflarePhoto("fixture"),(e:unknown)=>e instanceof ImageProviderError&&e.code==="IMAGE_NOT_CONFIGURED");
});

test("Gemini caption sends only marketing fields and keeps documented claims server-side", async t=>{
  const prior={fetch:globalThis.fetch,key:process.env.GEMINI_API_KEY,model:process.env.GEMINI_MODEL};
  t.after(()=>{globalThis.fetch=prior.fetch;for(const [name,value] of [["GEMINI_API_KEY",prior.key],["GEMINI_MODEL",prior.model]]) {
    if(value===undefined) delete process.env[name!];else process.env[name!]=value;
  }});
  process.env.GEMINI_API_KEY="fixture-key";process.env.GEMINI_MODEL="gemini-3.5-flash-lite";
  const brief={name:"Gerimis QA",inspiration:"Pagi yang tenang",profile:"Teh dan kayu",audience:"Pengguna harian",tone:"Hangat",visualConcept:"Cahaya lembut",
    positioning:{title:"Aroma harian",angle:"Momen tenang",segment:"Dewasa"},formula:"PRIVATE_RECIPE",notes:"INTERNAL_NOTES"};
  const parts=localCaption(brief).data;
  globalThis.fetch=async(input,init)=>{
    assert.match(String(input),/gemini-3.5-flash-lite:generateContent$/);
    const request=JSON.parse(String(init?.body));
    const sent=JSON.parse(request.contents[0].parts[0].text);
    assert.deepEqual(Object.keys(sent).sort(),["name","inspiration","profile","audience","tone","positioning"].sort());
    assert.ok(!JSON.stringify(request).includes("PRIVATE_RECIPE"));assert.ok(!JSON.stringify(request).includes("INTERNAL_NOTES"));
    return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(parts)}]}}]});
  };
  const result=await automaticCaption(brief);assert.match(result.method,/Gemini Live/);
  const caption=composeCaption(result.data,{...brief,origin:"Catatan pemasok lokal",longevity:"Hasil uji internal 4 jam",otherClaims:""});
  assert.match(caption,/Hasil uji internal 4 jam/);assert.equal(hasUnsupportedClaim(parts),false);
  assert.equal(hasUnsupportedClaim({...parts,story:"Tahan seharian selama 24 jam"}),true);
  globalThis.fetch=async()=>Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:"{}"}]}}]});
  await assert.rejects(automaticCaption(brief),/format/);
  globalThis.fetch=async()=>Response.json({error:{}},{status:429});
  await assert.rejects(automaticCaption(brief),/Kuota/);
});
