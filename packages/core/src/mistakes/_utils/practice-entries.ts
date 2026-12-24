import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type MistakePracticeFinishInput } from "../contract";
import { listReadyMistakes } from "../mistake-availability";
import { loadMistakeReplays } from "../mistake-replay";
import { loadNotebookSkillIds } from "../notebook-skills";
import { narrowToSkill, scopedMistakes } from "./mistake-scope";
import { mockMistakeWhere } from "./mock-practice";
import { type MistakeGoal, openVisibleMistakeWhere } from "./visible-mistake";

export async function loadPracticeEntries({
  mistakeIds,
  includeAllFormats,
  goal,
  mockId,
  skillId,
  skillIds,
  userId,
}: {
  mistakeIds?: string[];
  includeAllFormats?: boolean;
  goal: MistakeGoal | null;
  mockId?: string;
  skillId?: string;
  skillIds: string[] | null;
  userId: string;
}) {
  if (mistakeIds?.length === 0) {
    return [];
  }

  const mistakes = await prisma.mistake.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: {
      ...openVisibleMistakeWhere,
      ...(mistakeIds && { id: { in: mistakeIds } }),
      ...(mockId
        ? await mockMistakeWhere({ mockId, userId })
        : scopedMistakes({ goal, learner: { userId }, skillId, skillIds })),
    },
  });

  const replays = await loadMistakeReplays({ mistakes, userId });

  return mistakes.flatMap((mistake) => {
    const replay = replays.get(mistake.id);

    const standard =
      replay?.kind === "item" && ["multipleChoice", "trueFalse"].includes(replay.item.format);

    return replay && (mockId || includeAllFormats || standard) ? [{ ...mistake, replay }] : [];
  });
}

export async function hasPracticeRemaining({
  goal,
  input,
  timeZone,
  userId,
}: {
  goal: Goal | null;
  input: MistakePracticeFinishInput;
  timeZone: string;
  userId: string;
}): Promise<boolean> {
  const { blockId, ended, includeAllFormats, mockId, skillId } = input;

  if (!ended || blockId) {
    return false;
  }

  const skillIds = narrowToSkill({
    scopeSkillIds: goal && !mockId ? await loadNotebookSkillIds({ goal }) : null,
    skillId,
  });

  const entries = await loadPracticeEntries({
    goal,
    includeAllFormats,
    mockId,
    skillId,
    skillIds,
    userId,
  });

  const localDate = getDateInTimeZone({ date: new Date(), timeZone });

  return listReadyMistakes({ localDate, mistakes: entries, timeZone }).length > 0;
}
