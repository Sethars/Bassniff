import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { actor, HttpError } from "@/lib/access";
import { staffData, viewsFor, type StaffView } from "@/lib/staff";
import { StaffWorkspace } from "@/components/staff-workspace";

type Props = { searchParams: Promise<{ view?: string; project?: string }> };

export default async function StaffPage({ searchParams }: Props) {
  const params = await searchParams;
  let resolved: { view: StaffView; data: Awaited<ReturnType<typeof staffData>> };
  try {
    const user = await actor(await headers());
    const allowed = viewsFor(user);
    if (!params.view) {
      redirect("/staff?view=" + allowed[0] + (params.project ? "&project=" + encodeURIComponent(params.project) : ""));
    }
    if (!allowed.some(view => view === params.view)) notFound();
    const view = params.view as StaffView;
    const data = await staffData(user, view, params.project);
    resolved = { view, data };
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) redirect("/login");
    if (error instanceof HttpError && [403, 404].includes(error.status)) notFound();
    throw error;
  }
  return <StaffWorkspace {...resolved}/>;
}
