import sharp from "sharp";
import { HttpError, invalid } from "./access";

export const cloudflareImageModel = "@cf/black-forest-labs/flux-2-klein-9b";
const imageLimit = 12_000_000;
const pixelLimit = 24_000_000;

export class ImageProviderError extends Error {
  constructor(message: string, public code: string, public status?: number, public providerCodes: number[] = []) {
    super(message);
    this.name = "ImageProviderError";
  }
}

async function checkedImage(data: Buffer) {
  if (!data.length || data.length > imageLimit) return invalid("Pilih gambar berukuran 1 byte sampai 12 MB.");
  const image = sharp(data, {limitInputPixels:pixelLimit,failOn:"error"});
  const meta = await image.metadata().catch(()=>null);
  if (!meta?.width || !meta.height || !["jpeg","png","webp"].includes(meta.format ?? "") || (meta.pages ?? 1) !== 1) {
    return invalid("Pilih satu foto JPEG, PNG, atau WebP yang valid, maksimal 24 megapiksel.");
  }
  return { image, mime: "image/" + (meta.format === "jpeg" ? "jpeg" : meta.format) };
}

export async function normalizeFeedImage(data: Buffer) {
  const {image} = await checkedImage(data);
  try {
    return await image.rotate().resize(1080,1350,{fit:"cover",position:"centre"}).flatten({background:"#f4ece1"}).jpeg({quality:88}).toBuffer();
  } catch { return invalid("Gambar tidak dapat dibaca. Unggah foto JPEG, PNG, atau WebP lain."); }
}

export async function prepareBottleReference(data: Buffer) {
  const {image,mime} = await checkedImage(data);
  try {
    // Workers AI requires each reference to be smaller than 512 × 512.
    const reference = await image.rotate().resize(508,508,{fit:"inside",withoutEnlargement:true})
      .flatten({background:"#f4ece1"}).jpeg({quality:90}).toBuffer();
    return { original: new Uint8Array(data), reference: new Uint8Array(reference), mime };
  } catch { return invalid("Foto referensi tidak dapat dibaca. Pilih foto lain."); }
}

export function cloudflareImageConfiguration() {
  const missing = [!process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && "CLOUDFLARE_ACCOUNT_ID",
    !process.env.CLOUDFLARE_API_TOKEN?.trim() && "CLOUDFLARE_API_TOKEN"].filter((value): value is string=>Boolean(value));
  const validAccount = /^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? "");
  return { configured: !missing.length && validAccount, missing, invalidAccount: !missing.includes("CLOUDFLARE_ACCOUNT_ID") && !validAccount,
    model: cloudflareImageModel };
}

async function boundedJson(response: Response) {
  if (Number(response.headers.get("content-length")) > 20_000_000) throw new ImageProviderError("Respons gambar terlalu besar. Coba lagi atau unggah gambar.","IMAGE_INVALID_RESPONSE");
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 20_000_000) {
      await reader.cancel();
      throw new ImageProviderError("Respons gambar terlalu besar. Coba lagi atau unggah gambar.","IMAGE_INVALID_RESPONSE");
    }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; } catch { return null; }
}

export function decodeProviderImage(value: unknown) {
  if (typeof value !== "string") throw new ImageProviderError("Cloudflare tidak mengembalikan gambar. Coba prompt lain atau unggah gambar.","IMAGE_EMPTY_RESPONSE");
  const base64 = value.replace(/^data:image\/(?:jpeg|png|webp);base64,/,"");
  if (!base64.length || base64.length > 16_000_000 || base64.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new ImageProviderError("Data gambar Cloudflare tidak valid. Coba ulangi atau unggah gambar.","IMAGE_INVALID_RESPONSE");
  }
  const bytes = Buffer.from(base64,"base64");
  if (!bytes.length || bytes.length > imageLimit || bytes.toString("base64") !== base64) {
    throw new ImageProviderError("Data gambar Cloudflare tidak valid. Coba ulangi atau unggah gambar.","IMAGE_INVALID_RESPONSE");
  }
  return bytes;
}

export async function generateCloudflarePhoto(prompt: string, reference?: Uint8Array | null) {
  const config = cloudflareImageConfiguration();
  if (!config.configured) throw new ImageProviderError(config.invalidAccount
    ? "Cloudflare Account ID harus terdiri dari 32 karakter heksadesimal. Periksa CLOUDFLARE_ACCOUNT_ID."
    : "Konfigurasi gambar belum lengkap. Isi " + config.missing.join(" dan ") + " di .env lokal, lalu mulai ulang server.","IMAGE_NOT_CONFIGURED");
  const form = new FormData();
  form.set("prompt",prompt);
  form.set("width","1024");form.set("height","1280");
  if (reference) {
    const prepared = await prepareBottleReference(Buffer.from(reference));
    form.set("input_image_0",new Blob([new Uint8Array(prepared.reference)],{type:"image/jpeg"}),"bottle-reference.jpg");
  }
  let response: Response;
  try {
    response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + process.env.CLOUDFLARE_ACCOUNT_ID!.trim() + "/ai/run/" + cloudflareImageModel,{
      method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(65_000),
      headers:{Authorization:"Bearer " + process.env.CLOUDFLARE_API_TOKEN!.trim()},body:form,
    });
  } catch {
    throw new ImageProviderError("Cloudflare belum merespons. Periksa koneksi dan coba lagi; caption tetap tersimpan.","IMAGE_TEMPORARY");
  }
  const body = await boundedJson(response);
  const data = body && typeof body === "object" ? body as {success?:boolean;result?:{image?:unknown};image?:unknown;errors?:{code?:unknown}[]} : null;
  const codes = Array.isArray(data?.errors) ? data.errors.map(error=>error.code).filter((code): code is number=>typeof code === "number" && Number.isSafeInteger(code)).slice(0,5) : [];
  if ([401,403].includes(response.status)) throw new ImageProviderError("Token Cloudflare ditolak. Periksa token, Account ID, serta izin Workers AI Read dan Edit.","IMAGE_AUTH",response.status,codes);
  if ([402,429].includes(response.status)) throw new ImageProviderError("Kuota atau kredit Cloudflare terbatas. Periksa penggunaan/billing Workers AI, lalu coba lagi nanti.","IMAGE_QUOTA",response.status,codes);
  if (response.status >= 500 || response.status === 408) throw new ImageProviderError("Layanan gambar Cloudflare sedang bermasalah. Coba lagi nanti atau unggah gambar.","IMAGE_TEMPORARY",response.status,codes);
  if (!response.ok || data?.success === false) throw new ImageProviderError("Cloudflare menolak permintaan gambar. Periksa izin model dan konfigurasi akun; coba prompt lain atau unggah gambar.","IMAGE_REQUEST_FAILED",response.status,codes);
  return decodeProviderImage(data?.result?.image ?? data?.image);
}

export function safeImageFailure(error: unknown) {
  if (error instanceof ImageProviderError) return error;
  if (error instanceof HttpError) return new ImageProviderError("Hasil provider bukan gambar JPEG, PNG, atau WebP yang dapat dibaca. Coba lagi atau unggah gambar.","IMAGE_INVALID_RESPONSE");
  return new ImageProviderError("Gambar belum berhasil dibuat. Coba ulangi atau unggah gambar.","IMAGE_TEMPORARY");
}
