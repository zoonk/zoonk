import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { type ClassNeeds, listGoals, readClassNeeds } from "./read-class-needs";
import { isPathShown } from "./read-paths";

const classPathsSchema = z.object({
  /** Whoever needs a hand and has no path open on it, with what they'd work on first. */
  needs: z.array(
    z
      .object({
        name: z.string(),
        /** In the class's own order. */
        personIds: z.array(z.string()),
        skillId: z.string(),
      })
      .meta({ id: "ClassNeed" }),
  ),
  /** Each student's newest path. Whoever had none, or finished it a while ago, isn't here. */
  paths: z.array(
    z
      .object({
        done: z.int(),
        of: z.int(),
        personId: z.string(),
        /** They did all of it, and what it was for still needs a hand. */
        stillNeeds: z.boolean(),
      })
      .meta({ id: "StudentPathShare" }),
  ),
});

function listShares({ needs, now }: { needs: ClassNeeds; now: Date }) {
  return needs.students.flatMap(({ enrollmentId, personId }) => {
    // The newest first.
    const path = needs.paths.find((one) => one.enrollmentId === enrollmentId);

    if (!path || !isPathShown(path, now)) {
      return [];
    }

    const goal = needs.standings.find(
      (one) => one.personId === personId && one.skillId === path.goalSkillId,
    );

    return [
      {
        done: path.stops.filter(({ isDone }) => isDone).length,
        of: path.stops.length,
        personId,
        stillNeeds: path.finishedAt !== null && goal?.level === "needsHand",
      },
    ];
  });
}

/** Who in a class needs a hand and has no path yet, and how far along everybody else's is. */
export const seeClassPaths = defineSchoolRead({
  area: "learning",
  complete: async ({ needs, paths }) => {
    const names = await getSkillNameRows(toIdKey(needs.map(({ skillId }) => skillId)));
    const nameOf = new Map(names.map(({ id, name }) => [id, name]));

    return {
      needs: needs.map((need) => ({ ...need, name: nameOf.get(need.skillId) ?? "" })),
      paths,
    };
  },
  input: z.strictObject({ classId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClassPaths",
  needsLessons: true,
  output: classPathsSchema,
  run: async ({ actor, db, may, now, school, teaches }, { classId }) => {
    const needs = await readClassNeeds({ actor, classId, db, now, school, teaches });

    const goals =
      needs.isYearOpen && may("change", "work")
        ? listGoals({ isFor: ({ level }) => level === "needsHand", needs })
        : [];

    return {
      needs: [...Map.groupBy(goals, ({ skillId }) => skillId)]
        .map(([skillId, own]) => ({
          name: "",
          personIds: [...new Set(own.map(({ personId }) => personId))],
          skillId,
        }))
        .toSorted((a, b) => b.personIds.length - a.personIds.length),
      paths: listShares({ needs, now }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
