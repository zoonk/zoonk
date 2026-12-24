import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type MistakePracticeFinishInput } from "../contract";
import { listReadyMistakes } from "../mistake-availability";
import { loadMistakeReplays } from "../mistake-replay";
import { loadNotebookSkillIds } from "../notebook-skills";
import { narrowToSkill } from "./mistake-scope";
import { mockMistakeWhere } from "./mock-practice";
import { mistakesOf, openVisibleMistakeWhere } from "./visible-mistake";

export async function loadPracticeEntries({
  mistakeIds,
  includeAllFormats,
  mockId,
  owner,
  skillIds,
}: {
  mistakeIds?: string[];
  includeAllFormats?: boolean;
  mockId?: string;
  /** The goal the run is about, or the learner alone when it covers every goal. */
  owner: { organizationId?: string | null; userId: string };
  skillIds: string[] | null;
}) {
  const { userId } = owner;

  if (mistakeIds?.length === 0) {
    return [];
  }

  const mistakes = await prisma.orm.public.Mistake.where(openVisibleMistakeWhere)
    .where(mockId ? await mockMistakeWhere({ mockId, userId }) : mistakesOf(owner))
    .with((query) => mistakeIds && query.where((row) => row.id.in(mistakeIds)))
    .with((query) => skillIds && query.where((row) => row.skillId.in(skillIds)))
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .all();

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
    includeAllFormats,
    mockId,
    owner: goal ?? { userId },
    skillIds,
  });

  const localDate = getDateInTimeZone({ date: new Date(), timeZone });

  return listReadyMistakes({ localDate, mistakes: entries, timeZone }).length > 0;
}
