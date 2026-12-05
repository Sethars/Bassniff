import { NextResponse } from "next/server";
import { actor, needOwner } from "@/lib/access";
import { completeInstagram } from "@/lib/instagram-meta";

export async function GET(request: Request) {
  const query=new URL(request.url).searchParams;
  const url=new URL("/staff?view=instagram",process.env.BETTER_AUTH_URL??request.url);
  try {
    const owner=await actor(request.headers);
    needOwner(owner);
    const projectId=await completeInstagram(owner,query.get("state")??"",query.get("code")??"",request.headers);
    if(projectId) url.searchParams.set("project",projectId);
    url.searchParams.set("connection","success");
  } catch { url.searchParams.set("connection","error"); }
  return NextResponse.redirect(url,{headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
}
