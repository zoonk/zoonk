import { answerText } from "@/lib/text-answer";
import { findCompanyCourse } from "@zoonk/core/brands/lessons/company-courses";
import { writeCourseMarkdown } from "@zoonk/learner-web/company/page-markdown";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/text/[language]/courses/[courseSlug]">,
) {
  const { courseSlug: slug, language: asked } = await params;

  return answerText(asked, async ({ language, site: { organizationId }, toUrl }) => {
    const found = await findCompanyCourse({ language, organizationId, slug });
    return found && writeCourseMarkdown(found.course, toUrl);
  });
}
