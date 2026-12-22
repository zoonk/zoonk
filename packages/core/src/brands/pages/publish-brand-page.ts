import "server-only";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { getBrandEditor } from "../_utils/brand-actor";
import { type PublishAnswer } from "../changes/publish-answer";
import { publishEdits } from "../changes/publish-edits";

const fieldsSchema = z.strictObject({
  color: z.string().nullable().optional(),
  example: z.string().optional(),
  explorer: z.json().optional(),
  name: z.string().optional(),
  question: z.string().optional(),
});

/** The change engine checks each value; this only keeps out what isn't one of the page's fields. */
const editSchema = z.strictObject({ language: z.string(), set: fieldsSchema, was: fieldsSchema });

/** What a person changed on their company's page, and what each of those fields said before. */
export type BrandPageEdit = z.infer<typeof editSchema>;

type Fields = BrandPageEdit["set"];

function pick(fields: Fields, names: readonly (keyof Fields)[]) {
  return Object.fromEntries(
    names.flatMap((name) => (fields[name] === undefined ? [] : [[name, fields[name]]])),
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
  const editor = await getBrandEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = editSchema.safeParse(edit);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { language, set, was } = parsed.data;
  const id = editor.organizationId;

  const [site, page] = await Promise.all([
    prisma.brandSite.findUniqueOrThrow({ select: { id: true }, where: { organizationId: id } }),
    prisma.brandPage.findUnique({
      select: { id: true },
      where: { organizationLanguage: { language, organizationId: id } },
    }),
  ]);

  const rows = [
    { fields: ["name"] as const, id, model: "Organization" },
    { fields: ["color"] as const, id: site.id, model: "BrandSite" },
    ...(page
      ? [{ fields: ["example", "explorer", "question"] as const, id: page.id, model: "BrandPage" }]
      : []),
  ];

  const edits = rows
    .map(({ fields, ...row }) => ({ ...row, set: pick(set, fields), was: pick(was, fields) }))
    .filter((row) => Object.keys(row.set).length > 0);

  return publishEdits({ edits, organizationId });
}
