import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { io } from "next/cache";
import { getSession } from "../../users/get-session";
import { type ResumeDraft, findResumeDraft } from "./_utils/resume-draft";
import { type OnboardingResumeView } from "./onboarding-contract";
import { isPlanRevealOwed } from "./onboarding-steps";

export type OnboardingResumeResult =
  | { resume: OnboardingResumeView | null; status: "ready" }
  | { status: "unauthorized" };

type ResumeGoal = Pick<Goal, "id" | "kind" | "planRevealedAt" | "status" | "title">;

/** A draft newer than every goal comes first; otherwise the newest goal whose plan wasn't shown yet, or the day. */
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
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const [draft, goals] = await Promise.all([
    findResumeDraft(userId),
    prisma.goal.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, kind: true, planRevealedAt: true, status: true, title: true },
      where: { userId },
    }),
  ]);

  return { resume: toResume({ draft, goals }), status: "ready" };
}
