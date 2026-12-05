import type { staffData } from "@/lib/staff";
import type { Prisma } from "@prisma/client";

type Browserify<T> =
  T extends Date | Prisma.Decimal ? string :
  T extends readonly (infer U)[] ? Browserify<U>[] :
  T extends object ? { [K in keyof T]: Browserify<T[K]> } : T;
export type StaffData = Browserify<Awaited<ReturnType<typeof staffData>>>;
export type Project = NonNullable<StaffData["project"]>;
export type Formula = Project["formulas"][number];
export type Panel = Project["sessions"][number];
export type Material = StaffData["catalog"][number];
export type Action = (action: string, data: object, message?: string, handleError?: (message: string, code?: string) => boolean) => Promise<Record<string, unknown> | null>;
