"use server";

import { MAX_TYPED } from "@zoonk/core/schools/ask/find-people";
import { type OwnSearch, openOwnSearch } from "@zoonk/core/schools/ask/open-own-search";
import { type SearchStart, openSearch } from "@zoonk/core/schools/ask/open-search";
import { type SchoolSearch, searchSchool } from "@zoonk/core/schools/ask/search-school";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const startSchema = z.strictObject({ language: z.enum(SUPPORTED_LOCALES), schoolId: uuidSchema() });
const ownSchema = startSchema.pick({ language: true });

const askedSchema = z.strictObject({
  schoolId: uuidSchema(),
  typed: z.string().trim().min(1).max(MAX_TYPED),
});

export async function openSearchAction(
  sent: Unchecked<z.input<typeof startSchema>>,
): Promise<SearchStart | null> {
  const asked = startSchema.safeParse(sent);
  return asked.success ? openSearch(asked.data) : null;
}

export async function openOwnSearchAction(
  sent: Unchecked<z.input<typeof ownSchema>>,
): Promise<OwnSearch | null> {
  const asked = ownSchema.safeParse(sent);
  return asked.success ? openOwnSearch(asked.data) : null;
}

export async function searchSchoolAction(
  sent: Unchecked<z.input<typeof askedSchema>>,
): Promise<SchoolSearch | null> {
  const asked = askedSchema.safeParse(sent);
  return asked.success ? searchSchool(asked.data) : null;
}
