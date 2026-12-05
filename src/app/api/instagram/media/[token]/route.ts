import { NextResponse } from "next/server";
import { publicAsset } from "@/lib/instagram-meta";

export async function GET(_request:Request, {params}:{params:Promise<{token:string}>}) {
  try {
    const data=await publicAsset((await params).token);
    return new NextResponse(Buffer.from(data),{headers:{"Content-Type":"image/jpeg","Cache-Control":"no-store",
      "X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex"}});
  } catch { return new NextResponse(null,{status:404}); }
}
