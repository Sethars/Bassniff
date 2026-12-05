import { missing, needOwner, projectsFor } from "./access";
import type { Actor } from "./access";
import { db } from "./db";

export const staffViews = ["overview", "projects", "catalog", "settings"] as const;
export type StaffView = typeof staffViews[number];
export const viewsFor = (user: Actor): readonly StaffView[] =>
  user.role === "OWNER" ? staffViews : ["projects"];

export async function staffData(user: Actor, view: StaffView, projectId?: string) {
  if (!viewsFor(user).includes(view)) needOwner(user);

  const scope = projectsFor(user);
  const [projects, selected, catalog] = await Promise.all([
    db.project.findMany({ where: scope, orderBy: { name: "asc" }, select: { id: true, name: true, segment: true } }),
    projectId ? db.project.findFirst({ where: { ...scope, id: projectId },
      select: { id: true, name: true, segment: true, concept: true, priorities: true } }) : null,
    view === "catalog" ? db.material.findMany({ where: { workspaceId: user.workspaceId }, orderBy: { name: "asc" },
      select: { id: true, name: true, family: true } }) : [],
  ]);

  if (projectId && !selected) return missing();
  return { user, projects, selected, catalog };
}

export type StaffData = Awaited<ReturnType<typeof staffData>>;
