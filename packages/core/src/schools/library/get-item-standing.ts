import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { listNeededSkills } from "../../library/skills/needed-skills";
import { askSchool } from "../access/run-school-capability";
import { defineSchoolTask } from "../phone/define-school-task";
import { seeStanding } from "../teaching/see-standing";
import { listItemSkills } from "./item-lessons";

const MOST_BEFORE = 3;
const MOST_ASKED = 24;

const itemStandingSchema = z.object({
  behind: seeStanding.output.shape.behind,
  languages: seeStanding.output.shape.languages,
  skills: z.array(
    z.object({ id: z.string(), knows: z.number(), name: z.string(), tried: z.number() }),
  ),
});
export type ItemStanding = z.output<typeof itemStandingSchema>;

/**
 * How a class stands on what an item builds on: the skills it needs, and those of the last items taught.
 * Empty when the class hasn't worked on any.
 */
export async function getItemStanding({
  classSubjectId,
  itemId,
  taughtItemIds,
}: {
  classSubjectId: string;
  itemId: string;
  /** What the class did before, the latest last. */
  taughtItemIds: string[];
}): Promise<ItemStanding> {
  "use cache: private";

  const own = await listItemSkills(itemId);

  const [needed, ...earlier] = await Promise.all([
    listNeededSkills(toIdKey(own)),
    ...taughtItemIds
      .slice(-MOST_BEFORE)
      .toReversed()
      .map((id) => listItemSkills(id)),
  ]);

  const skillIds = [...new Set([...needed, ...earlier.flat()])].filter((id) => !own.includes(id));

  const answer = await askSchool(seeStanding, {
    classSubjectId,
    skillIds: skillIds.slice(0, MOST_ASKED),
  });

  if (answer.status !== "ready") {
    return { behind: [], languages: [], skills: [] };
  }

  const { skills, ...rest } = answer.data;
  const shown = skills.slice(0, MOST_BEFORE);
  const names = await getSkillNameRows(toIdKey(shown.map(({ id }) => id)));

  return {
    ...rest,
    skills: shown.flatMap((skill) => {
      const name = names.find(({ id }) => id === skill.id)?.name;
      return name ? [{ ...skill, name }] : [];
    }),
  };
}

export const openItemStanding = defineSchoolTask({
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    itemId: uuidSchema(),
    taughtItemIds: z.array(uuidSchema()),
  }),
  name: "openItemStanding",
  output: itemStandingSchema,
  run: async (asked) => ({ data: await getItemStanding(asked), status: "ready" }),
});
