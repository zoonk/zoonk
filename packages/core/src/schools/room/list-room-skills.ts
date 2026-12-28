import "server-only";
import { getLessonSkillRows, getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { type ListedItem } from "../library/library-contract";
import { STAGES, isOldEnough } from "../work/old-enough";

const MOST_SKILLS = 4;

/** What a paper card can answer. */
export const CARD_FORMATS = ["multipleChoice", "trueFalse"] as const;

/** What the class can be asked about: the skills of its latest lessons, and then of the topics it's at. */
export async function listRoomSkills({
  age,
  askedId,
  lessonIds,
  topics,
}: {
  age: number;
  /** The skill its teacher came for, wherever it's from. */
  askedId: string | undefined;
  lessonIds: string[];
  topics: readonly ListedItem[];
}) {
  const taught = await getLessonSkillRows(toIdKey(lessonIds));

  const newest = taught.toSorted(
    (a, b) => lessonIds.indexOf(a.lessonId) - lessonIds.indexOf(b.lessonId),
  );

  const inOrder = [
    ...new Set([
      ...newest.map(({ skillId }) => skillId),
      ...topics.flatMap(({ skillIds }) => skillIds),
    ]),
  ];

  const skillIds = toIdKey([...inOrder, ...(askedId ? [askedId] : [])]);

  const [names, askable] = await Promise.all([
    getSkillNameRows(skillIds),
    listSkillsToPractice({
      formats: CARD_FORMATS,
      skillIds,
      stages: STAGES.filter((stage) => isOldEnough({ age, stage })),
    }),
  ]);

  const latest = inOrder.filter((id) => askable.has(id)).slice(0, MOST_SKILLS);
  const isNew = askedId !== undefined && askable.has(askedId) && !latest.includes(askedId);

  return (isNew ? [askedId, ...latest] : latest).map((id) => ({
    id,
    name: names.find((row) => row.id === id)?.name ?? "",
  }));
}
