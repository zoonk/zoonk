import { db } from "@zoonk/db";
import { vi } from "vitest";
import { getPersonCacheTag } from "../cache/tags";
import {
  blankRemovedPictures,
  dropPictureCopies,
  endPageRemoval,
} from "../people/publish/page-removal";

export async function listPageRemovals(userId: string) {
  const tag = getPersonCacheTag(userId);
  const rows = await db.query.pageRemovals.findMany();
  return rows.filter(({ tags }) => tags.includes(tag));
}

/** What the API's run does, with every app answering `answer`. `sent` is what each was told, in order. */
export async function deliverPageRemovals(
  userId: string,
  { answer }: { answer?: ResponseInit } = {},
) {
  const sent: unknown[] = [];
  vi.stubEnv("APP_CACHE_SECRET", "secret");

  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: URL, request: RequestInit) => {
      sent.push(await new Response(request.body).json());
      return new Response(null, answer);
    }),
  );

  try {
    for (const { id } of await listPageRemovals(userId)) {
      // oxlint-disable-next-line no-await-in-loop -- `sent` keeps the order of one run's steps.
      await blankRemovedPictures(id);
      // oxlint-disable-next-line no-await-in-loop -- The copies go after the file is blank.
      await dropPictureCopies(id);
      // oxlint-disable-next-line no-await-in-loop -- It ends once every app answered.
      await endPageRemoval(id);
    }
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }

  return { sent };
}
