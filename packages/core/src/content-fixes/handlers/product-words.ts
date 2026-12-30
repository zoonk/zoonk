import { type TransactionClient, matching, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { type Json } from "../_utils/resolved-change";

const line = z.string().trim().min(1).max(PAGE_LIMITS.line);
const about = z.string().trim().min(1).max(PAGE_LIMITS.about);

/** What the company's page says of a product in one language. */
export const productSaidSchema = z.strictObject({ about: about.nullable(), line });

/** What it says of a new one, by language. */
export const newProductWords = z.partialRecord(
  z.enum(SUPPORTED_LOCALES),
  productSaidSchema.extend({ about: about.nullable().default(null) }),
);

export function firstLine(words: z.infer<typeof newProductWords> = {}): string | undefined {
  return Object.values(words)[0]?.line;
}

/** As the company's own words, which nothing Zoonk writes later replaces. Null takes a language's off. */
export async function writeProductWords(
  tx: TransactionClient,
  { now, productId, words }: { now: Date; productId: string; words: Record<string, Json> },
): Promise<void> {
  for (const [language, value] of Object.entries(words)) {
    if (value === null) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await tx.delete(tables.productWords).where(matching.productWords({ language, productId }));
    } else {
      const said = { ...productSaidSchema.parse(value), editedAt: now };

      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await tx
        .insert(tables.productWords)
        .values({ ...said, language, productId })
        .onConflictDoUpdate({
          set: said,
          target: [tables.productWords.productId, tables.productWords.language],
        });
    }
  }
}
