import "server-only";
import { db, foundRow } from "@zoonk/db";
import { z } from "zod";
import { getBrandActor } from "../_utils/brand-actor";
import { type PublishAnswer } from "../changes/publish-answer";
import { publishEdits } from "../changes/publish-edits";
import { companyLookSchema } from "../look/look-contract";

const words = z.string().nullable();

const fieldsSchema = z
  .strictObject({
    color: words,
    line: words,
    links: z.array(z.string()).nullable(),
    look: companyLookSchema.nullable(),
    name: words,
  })
  .partial();

/** The change engine checks each value; this only keeps out what isn't one of the page's fields. */
const editSchema = z.strictObject({ language: z.string(), set: fieldsSchema, was: fieldsSchema });

type Fields = z.infer<typeof fieldsSchema>;

/** What a field of the form is in the row it belongs to. */
type FormField = { id: string; model: string; name: keyof Fields };

function pick(values: Fields, row: readonly FormField[]): Fields {
  return Object.fromEntries(
    row.flatMap(({ name }) => (values[name] === undefined ? [] : [[name, values[name]]])),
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

  const rows = {
    color: { id: site.id, model: "BrandSite" },
    line: { id: page?.id ?? id, model: "BrandPage" },
    links: { id, model: "Organization" },
    look: { id: site.id, model: "BrandSite" },
    name: { id, model: "Organization" },
  };

  const fields: FormField[] = fieldsSchema
    .keyof()
    .options.filter((name) => set[name] !== undefined)
    .map((name) => ({ ...rows[name], name }));

  const edits = Map.groupBy(fields, (field) => field.id)
    .values()
    .toArray()
    .flatMap((row) => {
      const [first] = row;

      return first
        ? [{ id: first.id, model: first.model, set: pick(set, row), was: pick(was, row) }]
        : [];
    });

  return publishEdits({ edits, organizationId });
}
