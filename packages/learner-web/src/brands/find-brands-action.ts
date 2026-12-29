"use server";

import { searchBrandsAndProducts } from "@zoonk/core/brands/directory/list-brands";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { logRefusedInput } from "../lib/refused-input";

const FOUND_LIMIT = 4;
const MAX_QUERY_LENGTH = 200;

const inputSchema = z.object({ language: z.string(), query: z.string().max(MAX_QUERY_LENGTH) });

export type FoundBrands = Awaited<ReturnType<typeof searchBrandsAndProducts>>;

/** The companies and products someone may mean, as they type a name. */
export async function findBrandsAction(
  input: Unchecked<{ language: string; query: string }>,
): Promise<FoundBrands> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("findBrandsAction", parsed.error);
    return { brands: [], products: [] };
  }

  const { language, query } = parsed.data;
  return searchBrandsAndProducts({ language, limit: FOUND_LIMIT, query });
}
