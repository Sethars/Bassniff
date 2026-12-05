import Image from "next/image";

export function BrandMark() {
  return <span className="brand-mark"><Image src="/bassniff-mark.png" alt="" width={48} height={48} loading="eager"/></span>;
}

export function Brand() {
  return <span className="brand"><BrandMark/><strong>Bassniff<span>.</span></strong></span>;
}
