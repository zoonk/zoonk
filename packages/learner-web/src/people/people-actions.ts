"use server";

import { type PersonSummary } from "@zoonk/core/people/public/contract";
import {
  PEOPLE_PAGE_SIZE,
  listCompanyPeople,
  listProductPeople,
  searchCompanyPeople,
} from "@zoonk/core/people/public/list-people";
import { getHiddenUsernames, withoutHidden } from "@zoonk/core/people/safety/hidden-people";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { logRefusedInput } from "../lib/refused-input";

const MAX_WORDS = 200;

const placeSchema = z.object({ brandSlug: z.string(), productSlug: z.string().optional() });

/** Whose people a list is of: a company's, or those who use one of its products. */
export type PeoplePlace = z.infer<typeof placeSchema>;

const pageSchema = placeSchema.extend({ page: z.int().min(1) });
const searchSchema = z.object({ brandSlug: z.string(), query: z.string().max(MAX_WORDS) });

export async function loadPeopleAction(
  input: Unchecked<PeoplePlace & { page: number }>,
): Promise<{ isLast: boolean; people: PersonSummary[] } | null> {
  const parsed = pageSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("loadPeopleAction", parsed.error);
    return null;
  }

  const { brandSlug, page, productSlug } = parsed.data;

  const people = productSlug
    ? await listProductPeople({ brandSlug, page, productSlug })
    : await listCompanyPeople({ brandSlug, page });

  return { isLast: people.length < PEOPLE_PAGE_SIZE, people: await withoutHidden(people) };
}

export async function searchPeopleAction(
  input: Unchecked<{ brandSlug: string; query: string }>,
): Promise<PersonSummary[]> {
  const parsed = searchSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("searchPeopleAction", parsed.error);
    return [];
  }

  return withoutHidden(await searchCompanyPeople(parsed.data));
}

/** Whom this reader never meets, among people a page everyone shares already lists. */
export async function readHiddenAmongAction(usernames: Unchecked<string[]>): Promise<string[]> {
  const parsed = z.array(z.string()).safeParse(usernames);

  if (!parsed.success) {
    await logRefusedInput("readHiddenAmongAction", parsed.error);
    return [];
  }

  const hidden = new Set(await getHiddenUsernames());
  return parsed.data.filter((username) => hidden.has(username));
}
