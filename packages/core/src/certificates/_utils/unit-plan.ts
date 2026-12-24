import "server-only";
import { type Plan, type PlanItem, prisma } from "@zoonk/db";

export type UnitPlan = Pick<Plan, "createdAt" | "graph" | "settings"> & {
  items: readonly Pick<
    PlanItem,
    | "chapterId"
    | "id"
    | "completedAt"
    | "kind"
    | "lessonId"
    | "lessons"
    | "minutes"
    | "skillId"
    | "stage"
    | "status"
  >[];
};

/** What `loadCertificateUnits` reads of a plan. */
export const unitPlan = prisma.orm.public.Plan.fragment((plans) =>
  plans
    .select("createdAt", "graph", "settings")
    .include("items", (items) =>
      items
        .orderBy((item) => item.position.asc())
        .select(
          "chapterId",
          "completedAt",
          "id",
          "kind",
          "lessonId",
          "lessons",
          "minutes",
          "skillId",
          "stage",
          "status",
        ),
    ),
);
