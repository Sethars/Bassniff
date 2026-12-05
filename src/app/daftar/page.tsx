import type { Metadata } from "next";
import { Register } from "@/components/register";

export const metadata: Metadata = { title: "Buat akun" };

export default function RegisterPage() {
  return <Register/>;
}
