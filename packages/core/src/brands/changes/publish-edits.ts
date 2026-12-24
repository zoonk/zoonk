import "server-only";
import { z } from "zod";
import { idSchema } from "../../content-fixes/handlers/fix-handler";
import { type EditedField } from "./_utils/submit-changes";
import { type PublishAnswer, toPublishAnswer } from "./publish-answer";
import { publishBrandChanges } from "./publish-brand-changes";

const fieldsSchema = z.record(z.string(), z.json());

const ROW_KEYS: ReadonlySet<string> = new Set(["archive", "id", "model", "remove", "set", "was"]);

/** The change engine checks each value; this only takes the edit apart. */
const editSchema = z
  .looseObject({ id: idSchema, model: z.string(), set: fieldsSchema.optional(), was: fieldsSchema })
  .refine(
    ({ set, was, ...edit }) =>
      Object.keys(was).length > 0 &&
      [...Object.keys(set ?? {}), ...Object.keys(edit).filter((key) => !ROW_KEYS.has(key))].every(
        (field) => Object.hasOwn(was, field),
      ),
    { error: "was says what the person saw in everything the edit changes" },
  );

/**
 * One row's change with what the person saw in it: `was` has a value for each field of `set`, for
 * the operation itself, such as `setLessons`, or for what a deletion takes away.
 */
export type SeenEdit = z.infer<typeof editSchema>;

const editsSchema = z.array(editSchema).min(1);

function without(edit: SeenEdit, changed: readonly EditedField[]): SeenEdit[] {
  const fields = changed.filter(({ id }) => id === edit.id).map(({ field }) => field);

  if (fields.length === 0) {
    return [edit];
  }

  const left = Object.entries(edit.set ?? {}).filter(([field]) => !fields.includes(field));
  return left.length > 0 ? [{ ...edit, set: Object.fromEntries(left) }] : [];
}

type Published = { answer: PublishAnswer; kept: readonly EditedField[] };

async function publishRest({
  edits,
  kept,
  organizationId,
}: {
  edits: readonly SeenEdit[];
  kept: readonly EditedField[];
  organizationId?: string;
}): Promise<Published> {
  if (edits.length === 0) {
    return { answer: { status: "changed" }, kept };
  }

  const result = await publishBrandChanges({
    input: { fixes: edits.map(({ was: _was, ...change }) => ({ changes: [change] })) },
    organizationId,
    seen: edits.flatMap(({ id, was }) =>
      Object.entries(was).map(([field, value]) => ({ field, id, value })),
    ),
  });

  if (result.status === "changed") {
    return publishRest({
      edits: edits.flatMap((edit) => without(edit, result.fields)),
      kept: [...kept, ...result.fields],
      organizationId,
    });
  }

  return { answer: toPublishAnswer(result), kept };
}

/** The same as `publishEdits`, naming the row of each field that stayed out too. */
export async function publishSeenEdits({
  edits,
  organizationId,
}: {
  edits: unknown;
  organizationId?: string;
}): Promise<Published> {
  const parsed = editsSchema.safeParse(edits);

  return parsed.success
    ? publishRest({ edits: parsed.data, kept: [], organizationId })
    : { answer: { status: "invalid" }, kept: [] };
}

/**
 * Publishes what a person changed in a form, as one change the team can undo. A field someone else
 * changed since the person saw it stays as it is, and the others go live.
 */
export async function publishEdits({
  edits,
  organizationId,
}: {
  edits: unknown;
  organizationId?: string;
}): Promise<PublishAnswer> {
  const { answer, kept } = await publishSeenEdits({ edits, organizationId });

  return "batchId" in answer && kept.length > 0
    ? { ...answer, kept: kept.map(({ field }) => field) }
    : answer;
}
