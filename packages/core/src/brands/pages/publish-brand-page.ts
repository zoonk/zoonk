import "server-only";
import { db, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getBrandActor } from "../_utils/brand-actor";
import { type PublishAnswer } from "../changes/publish-answer";
import { publishSeenEdits } from "../changes/publish-edits";

/** The page's own fields, and the name of each group of courses by the group's id. */
const fieldsSchema = z.partialRecord(
  z.union([z.enum(["color", "example", "line", "name"]), uuidSchema()]),
  z.string().nullable(),
);

/** The change engine checks each value; this only keeps out what isn't one of the page's fields. */
const editSchema = z.strictObject({ language: z.string(), set: fieldsSchema, was: fieldsSchema });

type Fields = z.infer<typeof fieldsSchema>;

/** What a field of the form is in the row it belongs to. */
type FormField = { id: string; key: string; model: string; name: string };

function pick(values: Fields, row: readonly FormField[]): Fields {
  return Object.fromEntries(
    row.flatMap(({ key, name }) => (values[name] === undefined ? [] : [[key, values[name]]])),
  );
}

/**
 * Publishes a person's edits to their company's page, all of them as one change the team can undo.
 */
export async function publishBrandPage({
  edit,
  organizationId,
}: {
  edit: unknown;
  organizationId?: string;
}): Promise<PublishAnswer> {
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const parsed = editSchema.safeParse(edit);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { language, set, was } = parsed.data;
  const id = actor.organizationId;

  const [site, page] = await Promise.all([
    db.query.brandSites
      .findFirst({ columns: { id: true }, where: { organizationId: id } })
      .then(foundRow),
    db.query.brandPages.findFirst({
      columns: { id: true },
      where: { language, organizationId: id },
    }),
  ]);

  const toField = (name: string): FormField => {
    switch (name) {
      case "name":
        return { id, key: name, model: "Organization", name };
      case "color":
        return { id: site.id, key: name, model: "BrandSite", name };
      case "example":
      case "line":
        return { id: page?.id ?? id, key: name, model: "BrandPage", name };
      default:
        return { id: name, key: language, model: "AcademyShelf", name };
    }
  };

  const fields = Object.keys(set).map((name) => toField(name));

  const edits = Map.groupBy(fields, (field) => field.id)
    .values()
    .toArray()
    .flatMap((row) => {
      const [first] = row;

      return first
        ? [{ id: first.id, model: first.model, set: pick(set, row), was: pick(was, row) }]
        : [];
    });

  const { answer, kept } = await publishSeenEdits({ edits, organizationId });

  return "batchId" in answer && kept.length > 0
    ? {
        ...answer,
        kept: kept.flatMap(
          (stays) =>
            fields.find(({ id: row, key }) => row === stays.id && key === stays.field)?.name ?? [],
        ),
      }
    : answer;
}
