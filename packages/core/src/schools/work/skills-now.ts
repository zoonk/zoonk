import "server-only";
import { getLessonSkillRows, getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { type ListedItem } from "../library/library-contract";
import { listStagesToAsk } from "./old-enough";

type SkillNow = { hasQuestions: boolean; id: string; name: string; picture: LessonIcon | null };

/**
 * What a class can be asked about now: the skills of its latest lessons, and then of the topics it's at. Those with a
 * question come first, and the others are each a press from having some.
 */
export async function listSkillsNow({
  age,
  askedId,
  formats,
  lessonIds,
  most,
  topics,
}: {
  age: number;
  /** The skill its teacher came for, wherever it's from. */
  askedId?: string;
  /** What the class can answer with. Everything when it's left out. */
  formats?: Parameters<typeof listSkillsToPractice>[0]["formats"];
  /** Newest first. */
  lessonIds: readonly string[];
  most: number;
  topics: readonly ListedItem[];
}): Promise<SkillNow[]> {
  const taught = await getLessonSkillRows(toIdKey([...lessonIds]));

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
    listSkillsToPractice({ formats, skillIds, stages: listStagesToAsk(age) }),
  ]);

  const latest = [
    ...inOrder.filter((id) => askable.has(id)),
    ...inOrder.filter((id) => !askable.has(id)),
  ].slice(0, most);

  const isNew = askedId !== undefined && askable.has(askedId) && !latest.includes(askedId);

  const shown = isNew ? [askedId, ...latest] : latest;
  const pictures = await listSkillPictures(toIdKey(shown));

  return shown.map((id) => ({
    hasQuestions: askable.has(id),
    id,
    name: names.find((row) => row.id === id)?.name ?? "",
    picture: pictures.get(id) ?? null,
  }));
}
