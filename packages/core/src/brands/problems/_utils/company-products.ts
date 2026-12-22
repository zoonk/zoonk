import "server-only";
import { prisma } from "@zoonk/db";
import { z } from "zod";

const productLinesSchema = z.array(z.object({ line: z.string(), productId: z.string() }));

/** What a company offers, each with its page's line in this language, or else its description. */
export async function loadCompanyProducts({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}): Promise<{ id: string; line: string; name: string }[]> {
  const [products, page] = await Promise.all([
    prisma.product.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { description: true, id: true, name: true },
      where: { archivedAt: null, organizationId },
    }),
    prisma.brandPage.findUnique({
      select: { productLines: true },
      where: { organizationLanguage: { language, organizationId } },
    }),
  ]);

  const written = productLinesSchema.safeParse(page?.productLines).data ?? [];
  const lines = new Map(written.map(({ line, productId }) => [productId, line]));

  return products.map(({ description, id, name }) => ({
    id,
    line: lines.get(id) ?? description,
    name,
  }));
}
