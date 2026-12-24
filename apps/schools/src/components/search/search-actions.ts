"use server";

import {
  type OwnSearch,
  openOwnSearchInput,
  readOwnSearch,
} from "@zoonk/core/schools/ask/open-own-search";
import {
  type SearchStart,
  openSearchInput,
  readSearchStart,
} from "@zoonk/core/schools/ask/open-search";
import {
  type SchoolSearch,
  findInSchool,
  searchSchoolInput,
} from "@zoonk/core/schools/ask/search-school";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function openSearchAction(
  sent: Unchecked<z.input<typeof openSearchInput>>,
): Promise<SearchStart | null> {
  const asked = openSearchInput.safeParse(sent);
  const answer = asked.success ? await readSearchStart(asked.data) : null;
  return answer?.status === "ready" ? answer.data : null;
}

export async function openOwnSearchAction(
  sent: Unchecked<z.input<typeof openOwnSearchInput>>,
): Promise<OwnSearch | null> {
  const asked = openOwnSearchInput.safeParse(sent);
  const answer = asked.success ? await readOwnSearch(asked.data) : null;
  return answer?.status === "ready" ? answer.data : null;
}

export async function searchSchoolAction(
  sent: Unchecked<z.input<typeof searchSchoolInput>>,
): Promise<SchoolSearch | null> {
  const asked = searchSchoolInput.safeParse(sent);
  const answer = asked.success ? await findInSchool(asked.data) : null;
  return answer?.status === "ready" ? answer.data : null;
}
