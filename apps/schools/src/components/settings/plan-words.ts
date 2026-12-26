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

/**
 * The one line about what the plan leaves out. It's only here, for whoever handles the money: on every other
 * page, what a plan doesn't have isn't there.
 */
export async function getLeftOut(plan: SchoolContract["plan"]): Promise<string | null> {
  const t = await getExtracted();

  if (plan === "schoolAndLessons") {
    return null;
  }

  return plan === "school"
    ? t("Lessons students do on their own aren’t in it.")
    : t("Attendance, grades and messages to families aren’t open.");
}
