import "server-only";
import { desc, sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { askSchool, askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { changeClassPlan } from "./change-plan";
import { ownClassSchema, readOwnPlan } from "./own-plan";
import { gradeKeySchema, placeSchema } from "./plan-place";
import { savePlans } from "./save-plan";

const MOST_VERSIONS = 10;

const versionSchema = z
  .object({
    className: z.string(),
    content: ownClassSchema,
    /** The shared version it was made from. */
    planId: z.string(),
    sessionId: z.string(),
  })
  .meta({ id: "OwnVersion" });
export type OwnVersion = z.output<typeof versionSchema>;

/**
 * How this very account changed the class of one official item, in every school it's still in, the latest first.
 * One a colleague had a hand in isn't here, and neither is anything said about it, its class or its day.
 */
export const listOwnVersions = defineSchoolList({
  area: "teaching",
  from: () => "everySchool",
  input: z.strictObject({ itemId: uuidSchema() }),
  name: "listOwnVersions",
  needsLessons: true,
  output: z.object({ versions: z.array(versionSchema) }),
  run: async ({ personIds, reach }, { itemId }) => {
    const rows = await reach.classSessions.findMany({
      columns: { id: true, ownPlan: true, planId: true },
      limit: MOST_VERSIONS,
      orderBy: (row) => [desc(row.updatedAt), desc(row.id)],
      where: {
        // With no content it's the shared one, and nobody made it.
        RAW: ({ ownPlan }) => sql`jsonb_typeof(${ownPlan} -> 'content') = 'object'
          AND ${ownPlan} -> 'byIds' <> '[]' AND ${ownPlan} -> 'byIds' <@ ${JSON.stringify(personIds)}::jsonb`,
        itemIds: { arrayContains: [itemId] },
      },
      with: { classSubject: { columns: {}, with: { schoolClass: { columns: { name: true } } } } },
    });

    return {
      versions: rows.flatMap(({ classSubject, id, ownPlan, planId }) => {
        const { content } = readOwnPlan(ownPlan);
        const className = classSubject.schoolClass.name;
        return content && planId ? [{ className, content, planId, sessionId: id }] : [];
      }),
    };
  },
});

/** For a page's own cached read. */
export async function readOwnVersions(itemId: string): Promise<OwnVersion[]> {
  const answer = await askSchool(listOwnVersions, { itemId });
  return answer.status === "ready" ? answer.data.versions : [];
}

export const plannedVersionSchema = placeSchema.extend({
  classSubjectId: uuidSchema(),
  gradeKey: gradeKeySchema,
  itemId: uuidSchema(),
  /** The class it was made for. */
  versionId: uuidSchema(),
});

/**
 * Plans a class with a version of their own from another, in any of their schools. It's saved as the shared one
 * and then changed, so "Undo" goes back to that, and both ends are checked as whoever is asking.
 */
export async function planOwnVersion({
  classSubjectId,
  day,
  gradeKey,
  itemId,
  slot,
  versionId,
}: z.output<typeof plannedVersionSchema>): Promise<
  SchoolAnswer<z.output<typeof savePlans.output>>
> {
  const found = await askSchoolNow(listOwnVersions, { itemId });

  if (found.status !== "ready") {
    return found;
  }

  const version = found.data.versions.find(({ sessionId }) => sessionId === versionId);

  if (!version) {
    return { status: "notFound" };
  }

  const { content, planId } = version;
  const plans = [{ day, itemId, planId, slot }];
  const saved = await changeSchool(savePlans, { classSubjectId, gradeKey, plans });

  if (saved.status !== "ready") {
    return saved;
  }

  const {
    revisions: [revision = 0],
    sessionIds: [sessionId = ""],
  } = saved.data;

  const changed = await changeSchool(changeClassPlan, { content, revision, said: null, sessionId });

  return changed.status === "ready"
    ? { data: { revisions: [changed.data.revision], sessionIds: [sessionId] }, status: "ready" }
    : changed;
}
