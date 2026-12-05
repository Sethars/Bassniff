import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Login } from "@/components/login";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage() {
  const staff = await auth.api.getSession({ headers: await headers() });
  if (staff) redirect("/staff");
  return <Login demo={process.env.DEMO_MODE === "true"}/>;
}
