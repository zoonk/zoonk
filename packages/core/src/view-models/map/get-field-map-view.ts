import "server-only";
import { db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { cacheTag } from "next/cache";
import { getCertificatesCacheTag } from "../../cache/tags";
import { COURSE_GOALS } from "../../certificates/_utils/certificate-units";
import {
  type UnitGoal,
  loadCertificateUnits,
  loadHeldCertificates,
} from "../../certificates/_utils/load-certificate-units";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { countSkillStates } from "../../learner/mastery-state";
import { loadPlanCourse } from "../../plans/_utils/plan-course";
import { areLessonsFinished } from "../../plans/_utils/plan-end";
import { loadGoalMap } from "../_utils/goal-map";
import { listFadingSkills } from "../_utils/group-skills";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { buildStudyNext, loadMapCourses } from "./_utils/map-courses";
import { getPathMapAreas } from "./_utils/path-map-areas";
import { type FieldMapView } from "./map-contract";

export type FieldMapViewResult =
  | { map: FieldMapView; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

function isRefreshGoal(details: unknown): boolean {
  return isJsonObject(details) && details.purpose === "refresh";
}

async function readPlanCertificates({
  goal,
  plan,
}: {
  goal: UnitGoal;
  plan: SavedPlan | null;
}): Promise<FieldMapView["certificates"]> {
  cacheTag(getCertificatesCacheTag(goal.userId));

  if (!plan || !COURSE_GOALS.has(goal.kind)) {
    return null;
  }

  // Without a primary course only the whole plan can earn a certificate. An earlier award survives a re-plan.
  if (!goal.primaryCourseId && !areLessonsFinished(plan)) {
    const [award] = await loadHeldCertificates(db, goal);

    return award
      ? {
          earned: [{ code: award.code, courseLevel: null, locked: award.issuedAt === null }],
          unclaimed: [],
        }
      : null;
  }

  const { due, held, units } = await loadCertificateUnits({ goal, plan });

  const earned = units.flatMap((unit) => {
    const row = held.find((entry) => entry.key === unit.key);

    return row
      ? { code: row.code, courseLevel: unit.courseLevel, locked: row.issuedAt === null }
      : [];
  });

  if (earned.length === 0 && due.length === 0) {
    return null;
  }

  return { earned, unclaimed: due.map(({ audience, courseLevel }) => ({ audience, courseLevel })) };
}

export async function getPlanCertificates(goalId: string): Promise<FieldMapView["certificates"]> {
  "use cache: private";

  const resolved = await resolveViewGoal(goalId);

  if (resolved.status !== "ready") {
    return null;
  }

  const { goal } = resolved;
  const plan = await readSavedPlan(goal.userId, goal.id);
  return readPlanCertificates({ goal, plan });
}

/** Requires an owned goal (active by default); completed plans may offer next study, refresh goals lead with fading skills. */
export async function getFieldPathMapView(
  input: { goalId?: string } = {},
): Promise<FieldMapViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const loaded = await loadGoalMap({ goal });

  const map = { ...loaded, areas: getPathMapAreas(loaded) };

  const [{ course }, courses, certificates] = await Promise.all([
    loadPlanCourse({ goal, items: map.items }),
    loadMapCourses({ courseIds: map.courseIds, userId: goal.userId }),
    readPlanCertificates({ goal, plan: map.savedPlan }),
  ]);

  const areaCourses = courses.filter((entry) =>
    map.areas.some((area) => area.courseId === entry.courseId),
  );

  const skills = map.areas.flatMap((area) => area.skills);

  const view = {
    map: {
      areas: map.areas,
      certificates,
      counts: countSkillStates(skills),
      course,
      courses: areaCourses.map(({ courseId, title }) => ({ courseId, title })),
      goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
      next: map.finished ? buildStudyNext({ course, courses, goalKind: goal.kind }) : null,
      refresh: {
        emphasized: isRefreshGoal(goal.details),
        skills: listFadingSkills({ dayEndRecall: map.dayEndRecall, skills }),
      },
    },
    status: "ready" as const,
  };

  return inLearnerScript(view, {
    language: getGoalContentLanguage(goal),
    learnerText: ["displayName"],
    userId: goal.userId,
  });
}
