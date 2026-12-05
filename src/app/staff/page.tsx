import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { actor, HttpError } from "@/lib/access";
import { staffData } from "@/lib/staff";
import { StaffApp } from "@/components/staff-app";
import type { StaffData } from "@/components/staff-types";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ view?: string; project?: string; formula?: string; position?: string; idea?: string; connection?: string }> }) {
  const params = await searchParams;
  let user;
  try { user = await actor(await headers()); }
  catch (error) {
    if (error instanceof HttpError && error.status === 401) redirect("/login");
    if (error instanceof HttpError && error.status === 403) notFound();
    throw error;
  }
  if (user.role !== "OWNER" && (params.view === "market" || params.view === "instagram")) notFound();
  const allowed = user.role === "OWNER" ? ["overview", "projects", "rd", "testing", "market", "instagram", "catalog", "settings"] : ["rd", "testing"];
  if (!params.view) redirect("/staff?view=" + allowed[0] + (params.project ? "&project=" + encodeURIComponent(params.project) : ""));
  if (!allowed.includes(params.view)) notFound();
  let initial: StaffData;
  try {
    initial = JSON.parse(JSON.stringify(await staffData(user, params.project)));
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
  return <StaffApp initial={initial} view={params.view!} studioEntry={{formula:params.formula,position:params.position,idea:params.idea,connection:params.connection}}
    key={[params.view,params.project,params.formula,params.position,params.idea].join(":")}/>;
}
