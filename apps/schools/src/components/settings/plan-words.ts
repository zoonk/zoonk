import { getCurrentSchool } from "@/lib/current-school";
import { type SchoolPlanName } from "@zoonk/core/schools/plans/school-plan";
import { type SchoolContract } from "@zoonk/core/schools/plans/see-contract";
import { getExtracted } from "next-intl/server";

/** The plan's name, as the prices page says it. */
export async function getPlanName(plan: SchoolContract["plan"]): Promise<string> {
  const t = await getExtracted();

  if (plan === "schoolAndLessons") {
    return t({
      description: "The name of the plan that runs a school and teaches every student.",
      message: "School and lessons",
    });
  }

  return plan === "school"
    ? t({
        description: "The name of the plan that runs a school, without lessons for students.",
        message: "School",
      })
    : t({ description: "A school that has no paid plan.", message: "No plan" });
}

/** What a teacher alone gets of it: with no families there, and logins only once our team approved them, those aren't said. */
async function getPlanHasAlone(plan: SchoolPlanName): Promise<string> {
  const t = await getExtracted();

  return plan === "schoolAndLessons"
    ? t({
        description:
          "[plan-has] What the plan School and lessons adds to the plan School, for a teacher who works alone.",
        message: "Everything in School, with lesson plans, worksheets, questions, and AI.",
      })
    : t({
        description: "[plan-has] What the plan School has, for a teacher who works alone.",
        message: "Attendance, grades, and your own tests on paper.",
      });
}

async function getSchoolPlanHas(hasFamilies: boolean): Promise<string> {
  const t = await getExtracted();

  return hasFamilies
    ? t({
        description: "[plan-has] What the plan School has.",
        message:
          "Attendance, grades, report cards, messages to families, results, and your own tests on paper.",
      })
    : t({
        description: "[plan-has] What the plan School has, for a university or a college.",
        message: "Attendance, grades, report cards, results, and your own tests on paper.",
      });
}

/**
 * What's in a plan, in one line. It's only on the page about the plan, for whoever handles the money: on every
 * other page, what a plan doesn't have isn't there.
 */
export async function getPlanHas(plan: SchoolPlanName): Promise<string> {
  const [t, current] = await Promise.all([getExtracted(), getCurrentSchool()]);

  if (current?.school.kind === "solo") {
    return getPlanHasAlone(plan);
  }

  return plan === "schoolAndLessons"
    ? t({
        description: "[plan-has] What the plan School and lessons adds to the plan School.",
        message:
          "Everything in School, with lesson plans, worksheets, questions, lessons for each student, and AI.",
      })
    : getSchoolPlanHas(current?.school.hasFamilies ?? true);
}
