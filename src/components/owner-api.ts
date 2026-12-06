"use client";

import { useEffect, useState } from "react";

export async function ownerApi<T>(path:string,body?:object,signal?:AbortSignal):Promise<T> {
  const form=body instanceof FormData;
  const response=await fetch("/api/owner/"+path,{cache:"no-store",signal,...(body ? {
    method:"POST",body:form?body:JSON.stringify(body),...(!form?{headers:{"Content-Type":"application/json"}}:{}),
  }:{})});
  const data=await response.json().catch(()=>null);
  if(response.status===413) throw new Error(data?.error??"Ukuran unggahan melebihi batas server. Perkecil foto lalu coba lagi.");
  if(!response.ok) throw new Error(data?.error??"Permintaan belum dapat diproses.");
  return data as T;
}
export const ownerError=(error:unknown)=>error instanceof Error?error.message:"Perubahan gagal diproses.";
export function useOwnerResource<T>(path:string,interval=0) {
  const [state,setState]=useState<{path:string;data?:T;error?:string}>();
  const [version,refreshVersion]=useState(0);
  useEffect(()=>{
    const stop=new AbortController();
    let pending=false;
    const load=async()=>{
      if(pending) return;
      pending=true;
      try {
        const data=await ownerApi<T>(path,undefined,stop.signal);
        if(!stop.signal.aborted) setState({path,data});
      } catch(error) {
        if(!stop.signal.aborted) setState(current=>({path,data:current?.path===path?current.data:undefined,error:ownerError(error)}));
      } finally { pending=false; }
    };
    void load();
    const timer=interval?window.setInterval(load,interval):null;
    return ()=>{stop.abort();if(timer!==null)window.clearInterval(timer);};
  },[path,interval,version]);
  function update(patch:(data:T)=>T) {
    setState(current=>current?.path===path && current.data!==undefined ? {...current,data:patch(current.data)} : current);
  }
  return {...(state?.path===path?state:{}),reload:()=>refreshVersion(i=>i+1),update};
}
