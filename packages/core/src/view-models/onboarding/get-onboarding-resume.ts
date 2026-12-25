import "server-only";
import { type Goal, db } from "@zoonk/db";
import { io } from "next/cache";
import { getLearnerSession } from "../../users/get-session";
import { type ResumeDraft, findResumeDraft } from "./_utils/resume-draft";
import { type OnboardingResumeView } from "./onboarding-contract";
import { isPlanRevealOwed } from "./onboarding-steps";

export type OnboardingResumeResult =
  | { resume: OnboardingResumeView | null; status: "ready" }
  | { status: "unauthorized" };

type ResumeGoal = Pick<Goal, "id" | "kind" | "planRevealedAt" | "status" | "title">;

function toResume({
  draft,
  goals,
}: {
  draft: ResumeDraft | null;
  goals: ResumeGoal[];
}): OnboardingResumeView | null {
  if (draft) {
    return { ...draft, kind: "draft" };
  }

  const activeGoals = goals.filter((goal) => goal.status === "active");
  const latest = activeGoals.find((goal) => goal.kind !== "explain");

  if (latest && isPlanRevealOwed(latest)) {
    return { goalId: latest.id, kind: "goal", title: latest.title };
  }

  return activeGoals.length > 0 ? { kind: "today" } : null;
}

/** Resolves the session's continuation fresh at request time; callers may cache the complete display view. */
export async function getOnboardingResume(): Promise<OnboardingResumeResult> {
  await io();
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const [draft, goals] = await Promise.all([
    findResumeDraft(userId, session.site?.organizationId),
    db.query.goals.findMany({
      columns: { id: true, kind: true, planRevealedAt: true, status: true, title: true },
      orderBy: { createdAt: "desc" },
      where: { ...(session.site && { organizationId: session.site.organizationId }), userId },
    }),
  ]);

  return { resume: toResume({ draft, goals }), status: "ready" };
}
