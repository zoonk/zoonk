import "server-only";
import { suggestProfileTools } from "@zoonk/ai/tasks/profile/suggest-profile-tools";
import { prisma } from "@zoonk/db";
import { type OwedFollowUp } from "../../follow-ups/follow-up-contract";
import { claimAskUsage, isAskCurrent, settleAsk } from "../_utils/profile-follow-up";
import { loadProfileQuestionState, savedProfileAnswer } from "./_utils/profile-question-state";
import { PROFILE_CONTENT } from "./profile-options";
import { MAX_PROFILE_FAVORITES_LENGTH } from "./profile-question-rules";

type ToolsTask = Extract<OwedFollowUp, { kind: "suggestProfileTools" }>;

export async function writeProfileToolSuggestions(task: ToolsTask): Promise<string[] | null> {
  const {
    input: { language },
    userId,
  } = task;

  if (!(await isAskCurrent(task))) {
    return null;
  }

  const [state, goals] = await Promise.all([
    loadProfileQuestionState({ userId }),
    prisma.goal.findMany({
      orderBy: { createdAt: "desc" },
      select: { title: true },
      where: { status: "active", userId },
    }),
  ]);

  if (state.profile?.memoryEnabled === false) {
    return null;
  }

  const work = savedProfileAnswer({ question: "work", state });
  const studies = savedProfileAnswer({ question: "studies", state });

  if (work.question !== "work" || studies.question !== "studies") {
    throw new Error("Could not read the saved work and studies answers");
  }

  if (!(await claimAskUsage(task))) {
    return null;
  }

  const { data } = await suggestProfileTools({
    analytics: { contentScope: "personal", distinctId: userId },
    country: state.profile?.homeCountry ?? null,
    goals: goals.map(({ title }) => title),
    job: work.answer.job,
    language,
    studies: studies.answer.studies.map(({ field, subject }) => {
      const label = PROFILE_CONTENT[language].options.studies[field]?.label ?? field;
      return subject ? `${label}: ${subject}` : label;
    }),
    workStatus: work.answer.status,
  });

  const tools = data.tools.filter((name) => name.length <= MAX_PROFILE_FAVORITES_LENGTH);
  return tools.length > 0 ? tools : null;
}

export async function finishProfileToolSuggestions({
  task,
  result,
}: {
  task: ToolsTask;
  result: { status: "failed" } | { status: "generated"; tools: string[] | null };
}): Promise<void> {
  const { userId } = task;

  if (result.status === "failed") {
    await settleAsk(task, null);
    return;
  }

  const { tools } = result;

  await settleAsk(task, async (tx) => {
    const profile = await tx.userLearningProfile.findUnique({ where: { userId } });

    if (!tools || profile?.memoryEnabled === false) {
      return false;
    }

    const data = { suggestedTools: tools };

    await tx.userLearningProfile.upsert({
      create: { ...data, userId },
      update: data,
      where: { userId },
    });

    return true;
  });
}
