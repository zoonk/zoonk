import { errors } from "@/lib/api-errors";
import { withApiImageUrls } from "@/lib/file-urls";
import { createPaginatedResponse, decodeCursor } from "@/lib/pagination";
import { type PersonSummary } from "@zoonk/core/people/public/contract";
import { PEOPLE_PAGE_SIZE } from "@zoonk/core/people/public/list-people";
import { withoutHidden } from "@zoonk/core/people/safety/hidden-people";
import { NextResponse } from "next/server";

/** The cursor counts the people everyone shares, before the reader's own blocks leave any out. */
export async function peoplePageResponse({
  cursor,
  readPage,
}: {
  cursor?: string;
  readPage: (page: number) => Promise<PersonSummary[]>;
}) {
  const offset = cursor ? decodeCursor(cursor) : 0;

  if (offset === null || offset % PEOPLE_PAGE_SIZE !== 0) {
    return errors.badRequest("Invalid pagination cursor");
  }

  const people = await readPage(offset / PEOPLE_PAGE_SIZE + 1);

  const { pagination } = createPaginatedResponse({
    hasMore: people.length === PEOPLE_PAGE_SIZE,
    items: people,
    offset,
  });

  return NextResponse.json(withApiImageUrls({ data: await withoutHidden(people), pagination }));
}
