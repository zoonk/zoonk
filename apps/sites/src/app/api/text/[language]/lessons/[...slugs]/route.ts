import { answerText } from "@/lib/text-answer";
import { getCompanyLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import { writeLessonMarkdown } from "@zoonk/learner-web/company/page-markdown";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/text/[language]/lessons/[...slugs]">,
) {
  const {
    language: asked,
    slugs: [courseSlug = "", lessonSlug = null],
  } = await params;

  return answerText(asked, async ({ language, site: { organizationId }, toUrl }) => {
    const page = await getCompanyLesson({ courseSlug, language, lessonSlug, organizationId });
    return page && writeLessonMarkdown(page, toUrl);
  });
}
