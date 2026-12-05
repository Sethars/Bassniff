export type TrendsList="TOP"|"RISING";
export type TrendsKind="QUERY"|"TOPIC";
export type TrendsRow={rank:number;line:number;term:string;interestRaw:string;changeRaw:string;interest:number|null;change:number|null;breakout:boolean;issues:string[]};
const clean=(s:string)=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const queryHeaders=["query","queries","kueri","kata kunci","search term","search terms","penelusuran"];
const topicHeaders=["topic","topics","topik"];
const interestHeaders=["search interest","interest","minat penelusuran","minat pencarian","indeks minat","indeks","index","value","nilai"];
const changeHeaders=["increase percent","increase percentage","kenaikan persen","peningkatan persen","persentase kenaikan","perubahan persen","change","growth","pertumbuhan"];
function readCsv(text:string,separator:string) {
  const rows:{cells:string[];line:number}[]=[];let cells:string[]=[],value="",quoted=false,closed=false,line=1,start=1;
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(quoted){if(c==='"'&&text[i+1]==='"'){value+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else{value+=c;if(c==='\n')line++;}}
    else if(c===separator||c==='\n'){cells.push(value);value="";closed=false;if(c==='\n'){rows.push({cells,line:start});cells=[];line++;start=line;}}
    else if(c==='"'&&!value&&!closed)quoted=true;
    else if(closed&&/\s/.test(c))continue;
    else if(c==='"'||closed)throw new Error("Tanda kutip CSV tidak valid pada baris "+line+".");
    else value+=c;
  }
  if(quoted)throw new Error("Tanda kutip CSV belum ditutup pada baris "+start+".");
  if(cells.length||value)rows.push({cells:[...cells,value],line:start});
  return rows;
}
export function parsePercent(raw:string) {
  let value=raw.trim().replace(/[\s\u00a0\u202f]/g,"").replace(/%$/,"");
  if(!/^[+-]?\d+(?:[.,]\d+)*$/.test(value))return null;
  if(/^[+-]?\d{1,3}(?:[.,]\d{3})+$/.test(value))value=value.replace(/[.,]/g,"");
  else if(value.includes(",")&&value.includes(".")) {
    const decimal=value.lastIndexOf(",")>value.lastIndexOf(".")?",":".";
    value=value.split(decimal==="."?",":".").join("").replace(decimal,".");
  } else value=value.replace(",",".");
  const number=Number(value);return Number.isFinite(number)?number:null;
}
export function inferTrendsFile(fileName:string) {
  const dates=fileName.match(/_(\d{8})-(\d{4})_(\d{8})-(\d{4})\.csv$/i);
  const format=(day:string,time:string)=>`${day.slice(0,4)}-${day.slice(4,6)}-${day.slice(6,8)}T${time.slice(0,2)}:${time.slice(2)}`;
  return {listType:fileName.includes("rising-searches")?"RISING" as const:fileName.includes("top-searches")?"TOP" as const:null,
    region:/_ID_/.test(fileName)?"Indonesia":"",start:dates?format(dates[1],dates[2]):"",end:dates?format(dates[3],dates[4]):""};
}
export function parseGoogleTrendsCsv(input:string,listType:TrendsList="TOP") {
  if(Buffer.byteLength(input,"utf8")>1_000_000)throw new Error("CSV maksimal 1 MB.");
  const text=input.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  let parsed:ReturnType<typeof readCsv>|undefined,headerIndex=-1,headers:string[]=[];
  for(const delimiter of [",",";","\t"]) {
    try{const rows=readCsv(text,delimiter);const at=rows.slice(0,15).findIndex(row=>row.cells.some(cell=>[...queryHeaders,...topicHeaders].includes(clean(cell))));
      if(at>=0&&rows[at].cells.length>=2){parsed=rows;headerIndex=at;headers=rows[at].cells.map(clean);break;}}
    catch(error){if(delimiter===","&&text.includes('"')&&!text.includes(";")&&!text.includes("\t"))throw error;}
  }
  if(!parsed||headerIndex<0)throw new Error("Header CSV Google Trends tidak dikenali. Gunakan ekspor Top/Rising Queries atau Topics asli.");
  const termIndex=headers.findIndex(h=>queryHeaders.includes(h)||topicHeaders.includes(h));
  let interestIndex=headers.findIndex(h=>interestHeaders.includes(h)),changeIndex=headers.findIndex(h=>changeHeaders.includes(h));
  if(listType==="RISING"&&interestIndex>=0&&["value","nilai"].includes(headers[interestIndex])&&changeIndex<0){changeIndex=interestIndex;interestIndex=-1;}
  if(interestIndex<0&&changeIndex<0)throw new Error("Kolom nilai/minat penelusuran tidak ditemukan.");
  if(new Set(headers).size!==headers.length)throw new Error("Header CSV memiliki kolom duplikat.");
  const entries=parsed.slice(headerIndex+1).filter(row=>row.cells.some(cell=>cell.trim()));
  if(entries.length>500)throw new Error("Maksimal 500 baris per file.");
  const rows:TrendsRow[]=entries.map((row,index)=>{
    const term=(row.cells[termIndex]??"").trim(),interestRaw=interestIndex<0?"":row.cells[interestIndex]??"",changeRaw=changeIndex<0?"":row.cells[changeIndex]??"";
    const issues:string[]=[];
    if(row.cells.length!==headers.length)issues.push("Jumlah kolom berbeda dari header.");
    if(!term)issues.push("Kueri/topik kosong.");if(term.length>300)issues.push("Kueri/topik lebih dari 300 karakter.");
    const interest=interestRaw.trim()&&/^\d+(?:[.,]\d+)?$/.test(interestRaw.trim())?Number(interestRaw.trim().replace(",",".")):null;
    if(interestRaw.trim()&&interestRaw.trim()!=="<1"&&(interest===null||interest<0||interest>100))issues.push("Indeks minat harus 0–100, <1, atau kosong.");
    const breakout=["breakout","melonjak","melejit","naik pesat","peningkatan pesat"].includes(clean(changeRaw));
    const change=changeRaw.trim()&&!breakout?parsePercent(changeRaw):null;
    if(changeRaw.trim()&&!breakout&&change===null)issues.push("Nilai perubahan bukan angka/persentase atau Breakout.");
    return {rank:index+1,line:row.line,term,interestRaw,changeRaw,interest,change,breakout,issues};
  });
  return {entryKind:topicHeaders.includes(headers[termIndex])?"TOPIC" as const:"QUERY" as const,rows,
    validCount:rows.filter(r=>!r.issues.length).length,invalidCount:rows.filter(r=>r.issues.length).length};
}
export function queryClassification(term:string,kind:TrendsKind) {
  const text=clean(term);
  if(kind==="TOPIC")return "Topik Google · perlu ditinjau";
  if(/\b(harga|price|berapa)\b/.test(text))return "Pencarian merek dan harga";
  if(/\b(le male|sauvage|orgsm|farhampton|alpha|scandalous)\b/.test(text))return "Pencarian varian spesifik";
  if(/\b(tahan lama|awet|long lasting|rekomendasi|terbaik|best|pria|wanita|cowok|cewek|bayi|anak|isi ulang)\b/.test(text))return "Kebutuhan pembeli";
  return "Eksplorasi merek atau produk";
}
