import "server-only";
import { type Goal, asc, db } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type MistakePracticeFinishInput } from "../contract";
import { listReadyMistakes } from "../mistake-availability";
import { loadMistakeReplays } from "../mistake-replay";
import { loadNotebookSkillIds } from "../notebook-skills";
import { scopedMistakes } from "./mistake-scope";
import { mockMistakeWhere } from "./mock-practice";
import { type MistakeGoal, openVisibleMistakeWhere } from "./visible-mistake";

export async function loadPracticeEntries({
  mistakeIds,
  includeAllFormats,
  goal,
  mockId,
  skillIds,
  topicId,
  userId,
}: {
  mistakeIds?: string[];
  includeAllFormats?: boolean;
  goal: MistakeGoal | null;
  mockId?: string;
  skillIds: string[] | null;
  topicId?: string;
  userId: string;
}) {
  if (mistakeIds?.length === 0) {
    return [];
  }

  const mistakes = await db.query.mistakes.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      ...openVisibleMistakeWhere,
      ...(mistakeIds && { id: { in: [...mistakeIds] } }),
      ...(mockId
        ? await mockMistakeWhere({ mockId, userId })
        : scopedMistakes({ goal, learner: { userId }, skillIds, topicId })),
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

  const skillIds = goal && !mockId ? await loadNotebookSkillIds({ goal }) : null;

  const entries = await loadPracticeEntries({
    goal,
    includeAllFormats,
    mockId,
    skillIds,
    topicId: skillId,
    userId,
  });

  const localDate = getDateInTimeZone({ date: new Date(), timeZone });

  return listReadyMistakes({ localDate, mistakes: entries, timeZone }).length > 0;
}
