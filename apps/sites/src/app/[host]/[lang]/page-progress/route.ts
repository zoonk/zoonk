import { getPageProgress } from "@/lib/page-progress";
import { getTeamSite } from "@/lib/site";
import { getTeamFirstLesson } from "@zoonk/core/brands/academy/first-lesson";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";

const NO_STORE = { headers: { "cache-control": "no-store" } };

/**
 * For a browser that waits for a page or its courses: whether there's more than it shows. With a
 * course, only whether the lesson its team waits for is still being written.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/[host]/[lang]/page-progress">,
) {
  const courseId = new URL(request.url).searchParams.get("course");

  if (courseId) {
    const { status } = await getTeamFirstLesson({ courseId });
    return new Response(status, NO_STORE);
  }

  const [live, { lang: language }] = await Promise.all([getRequestSite(), params]);
  const site = live ?? (await getTeamSite());

  return site
    ? new Response(await getPageProgress({ language, site }), NO_STORE)
    : new Response(null, { status: 404 });
}
