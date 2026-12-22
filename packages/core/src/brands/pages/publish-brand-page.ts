import "server-only";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { publishBrandChanges } from "../changes/publish-brand-changes";

/** The change engine checks each value; this only keeps out what isn't one of the page's fields. */
const editSchema = z.strictObject({
  color: z.string().nullable().optional(),
  example: z.string().optional(),
  explorer: z.unknown().optional(),
  language: z.string(),
  name: z.string().optional(),
  question: z.string().optional(),
});

/** What a person changed on their company's page. A field left out stays as it is. */
export type BrandPageEdit = z.infer<typeof editSchema>;

function hasFields(fields: object): boolean {
  return Object.values(fields).some((value) => value !== undefined);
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
}): Promise<
  | BrandRefusal
  | { batchId: string; status: "published" }
  | { status: "changed" | "invalid" | "subscriptionNeeded" }
> {
  const editor = await getBrandEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = editSchema.safeParse(edit);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { color, language, name, ...words } = parsed.data;
  const id = editor.organizationId;

  const [site, page] = await Promise.all([
    prisma.brandSite.findUniqueOrThrow({ select: { id: true }, where: { organizationId: id } }),
    prisma.brandPage.findUnique({
      select: { id: true },
      where: { organizationLanguage: { language, organizationId: id } },
    }),
  ]);

  const changes = [
    { id, model: "Organization", set: { name } },
    { id: site.id, model: "BrandSite", set: { color } },
    ...(page ? [{ id: page.id, model: "BrandPage", set: words }] : []),
  ].filter((change) => hasFields(change.set));

  const result = await publishBrandChanges({
    input: {
      fixes: changes.map(({ set, ...change }) => ({
        changes: [
          {
            ...change,
            set: Object.fromEntries(Object.entries(set).filter(([, value]) => value !== undefined)),
          },
        ],
      })),
    },
    organizationId,
  });

  if (result.status === "published") {
    return result.fixes.every((fix) => fix.status === "applied")
      ? { batchId: result.batchId, status: "published" }
      : { status: "changed" };
  }

  return result.status === "forbidden" ||
    result.status === "unauthorized" ||
    result.status === "subscriptionNeeded"
    ? { status: result.status }
    : { status: "invalid" };
}
