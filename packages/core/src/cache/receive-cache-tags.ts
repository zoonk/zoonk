import { dangerouslyDeleteBySrcImage } from "@vercel/functions";
import { chunk } from "@zoonk/utils/chunk";
import { safeAsync } from "@zoonk/utils/error";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { revalidateTag } from "next/cache";
import { COURSE_CACHE_SECRET_HEADER, courseContentTagsSchema } from "./course-content-tags";

/** Vercel documents this many tags for one purge, and each picture is one. */
const PICTURES_EACH = 16;

const RESPONSE_HEADERS = { "Cache-Control": "no-store" };

/** Internal cross-app invalidation; authentication precedes body parsing or any cache change. */
export async function POST(request: Request): Promise<Response> {
  if (
    !matchesSharedSecret(
      process.env.APP_CACHE_SECRET,
      request.headers.get(COURSE_CACHE_SECRET_HEADER),
    )
  ) {
    return Response.json({ error: "Unauthorized" }, { headers: RESPONSE_HEADERS, status: 401 });
  }

  const { data, error } = await safeAsync(async (): Promise<unknown> => request.json());
  const body = courseContentTagsSchema.safeParse(data);

  if (error || !body.success) {
    return Response.json(
      { error: "Invalid cache tags" },
      { headers: RESPONSE_HEADERS, status: 400 },
    );
  }

  const tags = [...new Set(body.data.tags)];

  tags.forEach((tag) => {
    revalidateTag(tag, { expire: 0 });
  });

  await Promise.all(
    chunk(body.data.pictures, PICTURES_EACH).map((urls) => dangerouslyDeleteBySrcImage(urls)),
  );

  return Response.json({ revalidated: tags.length }, { headers: RESPONSE_HEADERS });
}
