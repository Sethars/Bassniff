export const day = 86_400_000;
export const marketSources = ["GNEWS", "YOUTUBE", "TIKTOK"] as const;
export const perfumeQuery = "(parfum OR fragrance) AND (aroma OR ulasan OR rilis OR parfum)";
export type Product = {
  id: string; brand: string; name: string; variant: string; family: string; aliases?: string[];
  notes: { name: string; url: string }[]; releasedAt?: string;
};
const notes = (url: string, names: string[]) => names.map(name => ({ name, url }));
const hmns = "https://hmnsperfume.com/id/pages/catalog-hmns-2";
export const liveProducts: Product[] = [
  { id:"hmns-alpha", brand:"HMNS", name:"Alpha", aliases:["Alfa"], variant:"", family:"Woody",
    notes:notes(hmns,["Sitrus","Rumput","Kayu cedar","Teh hijau"]) },
  { id:"hmns-orgsm", brand:"HMNS", name:"ORGSM", aliases:["Orgasm"], variant:"", family:"Floral",
    notes:notes("https://hmnsperfume.com/products/orgsm",["Apel merah","Mawar","Melati","Peony","Amber","Vanila"]) },
  { id:"hmns-melting", brand:"HMNS", name:"ORGSM", aliases:["Orgasm"], variant:"Melting Temptation", family:"", notes:[] },
  { id:"hmns-farhampton", brand:"HMNS", name:"Farhampton", variant:"", family:"Fougère", notes:[] },
];
export function demoProducts(now: Date): Product[] {
  return [
    { id:"demo-gerimis", brand:"Studio Awan", name:"Gerimis Pagi", variant:"EDP", family:"Woody",
      notes:notes("https://studio-awan.example/katalog/gerimis",["Sitrus","Kayu cedar","Teh hijau"]),
      releasedAt:new Date(now.getTime()-5*day).toISOString() },
    { id:"demo-cahaya", brand:"Ruang Atsiri", name:"Cahaya Sore", variant:"Intense", family:"Ambery",
      notes:notes("https://ruang-atsiri.example/katalog/cahaya",["Amber","Kayu cedar","Vanila"]),
      releasedAt:"2025-04-15T00:00:00Z" },
    { id:"demo-dedeka", brand:"Arsip Aroma", name:"Dedeka", variant:"EDP", family:"Floral", notes:[] },
  ];
}
export function normalize(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
const contains = (text: string, word: string) => (" " + text + " ").includes(" " + normalize(word) + " ");
export function matchedProducts(headline: string, products: Product[]) {
  const text = normalize(headline);
  // A name alone, or an unspecified variant, is not evidence.
  return products.filter(p => {
    if (!contains(text, p.brand) || ![p.name, ...(p.aliases ?? [])].some(alias => contains(text, alias))) return false;
    if (p.variant) return contains(text, p.variant);
    return !products.some(other => other !== p && productFamilyKey(other) === productFamilyKey(p) &&
      other.variant && contains(text, other.variant));
  });
}
export const productFamilyKey = (p: { brand: string; name: string }) => normalize(p.brand) + "|" + normalize(p.name);
export const productKey = (p: { brand: string; name: string; variant: string }) => productFamilyKey(p) + "|" + normalize(p.variant);
export function canonicalUrl(value: string) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return undefined;
    url.hash = "";
    for (const key of Array.from(url.searchParams.keys())) if (/^(utm_|fbclid$|gclid$|mc_)/i.test(key)) url.searchParams.delete(key);
    url.searchParams.sort();
    return url.toString();
  } catch { return undefined; }
}

export type Observation = { externalId: string; title: string; url: string; publisher: string;
  publishedAt: Date | null; fetchedAt: Date; metrics?: unknown; source: typeof marketSources[number] };
const time = (o: Observation) => o.publishedAt?.getTime() ?? -Infinity;

export function dedupeArticles(rows: Observation[]) {
  const unique: Observation[] = [];
  for (const row of [...rows].sort((a,b) => time(a)-time(b) || a.externalId.localeCompare(b.externalId))) {
    const fingerprint = normalize(row.title);
    if (unique.some(other => canonicalUrl(other.url) === canonicalUrl(row.url) ||
      (fingerprint.length >= 24 && normalize(other.title) === fingerprint && Math.abs(time(other)-time(row)) <= 3*day))) continue;
    unique.push(row);
  }
  return unique.sort((a,b) => time(b)-time(a));
}

export function summarizeMarket(products: Product[], rows: Observation[], filters: {
  days: number; now: Date; publisher?: string; family?: string; coveredSince?: Date | null;
}) {
  const date = filters.now.getTime();
  const start = date - filters.days * day;
  const articleWindow = rows.filter(row => row.source === "GNEWS" && time(row) >= start && time(row) <= date);
  const publishers = [...new Set(articleWindow.map(o=>o.publisher))].sort();
  const articles = dedupeArticles(articleWindow.filter(row => !filters.publisher || row.publisher === filters.publisher));
  const byProduct = new Map<string, Observation[]>();
  for (const article of articles) for (const p of matchedProducts(article.title, products)) {
    const list = byProduct.get(p.id) ?? [];
    list.push(article);
    byProduct.set(p.id, list);
  }
  const families = [...new Set(products.map(p=>p.family).filter(Boolean))].sort();
  const ranked = products.flatMap(p=>{
    const evidence = byProduct.get(p.id);
    if (!evidence?.length || (filters.family && p.family!==filters.family)) return [];
    const released = p.releasedAt ? Date.parse(p.releasedAt) : NaN;
    const earlierStart = start - filters.days*day;
    const previouslyDiscussed = rows.some(row=>row.source==="GNEWS" && time(row)>=earlierStart && time(row)<start &&
      (!filters.publisher || row.publisher===filters.publisher) && matchedProducts(row.title, products).some(pr=>pr.id===p.id));
    const classification = released>=start && released<=date ? "Rilis baru" :
      released<earlierStart && evidence.length>=2 && !previouslyDiscussed && (filters.coveredSince?.getTime() ?? Infinity)<=earlierStart
        ? "Kembali dibahas" : null;
    return [{ ...p, count:evidence.length, articles:evidence, classification,
      videos:rows.filter(row=>row.source==="YOUTUBE" && time(row)>=start && time(row)<=date && matchedProducts(row.title, products).some(pr=>pr.id===p.id))
        .sort((a,b)=>time(b)-time(a)) }];
  }).sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name));
  const verified = ranked.filter(p=>p.notes.length>0);
  const counts = new Map<string,{ name:string; products:{ name:string; url:string }[] }>();
  for (const product of verified) {
    const seen = new Set<string>();
    for (const note of product.notes) {
      const key = normalize(note.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const item = counts.get(key) ?? {name:note.name, products:[]};
      item.products.push({name:[product.brand,product.name,product.variant].filter(Boolean).join(" "),url:note.url});
      counts.set(key,item);
    }
  }
  const sortedNotes = Array.from(counts.values()).sort((a,b)=>b.products.length-a.products.length || a.name.localeCompare(b.name));
  const wibOffset = 7 * 60 * 60 * 1000;
  const dateKey = (timestamp: number) => new Date(timestamp + wibOffset).toISOString().slice(0,10);
  const firstDay = Math.floor((start + wibOffset) / day) * day - wibOffset;
  const dates = Array.from({ length: Math.floor((date - firstDay) / day) + 1 }, (_,index)=>dateKey(firstDay + index * day));
  const dailyProducts = ranked.map(product=>{
    const daily = new Map<string,number>();
    for (const article of product.articles) {
      const key = dateKey(article.publishedAt!.getTime());
      daily.set(key,(daily.get(key) ?? 0) + 1);
    }
    return { id: product.id, name: [product.brand,product.name,product.variant].filter(Boolean).join(" "),
      total: product.count, values: dates.map(date=>daily.get(date) ?? 0) };
  });
  const dailyNotes = sortedNotes.map(note=>{
    const products = ranked.flatMap((product,index)=>product.notes.some(n=>normalize(n.name)===normalize(note.name)) ? [dailyProducts[index]] : []);
    return { id: note.name, name: note.name, total: note.products.length,
      values: dates.map((_,index)=>products.filter(product=>product.values[index] > 0).length) };
  });
  return { ranked, verifiedCount:verified.length, unverifiedCount:ranked.length-verified.length, publishers, families,
    notes: sortedNotes, timeline: { dates, products: dailyProducts, notes: dailyNotes } };
}
