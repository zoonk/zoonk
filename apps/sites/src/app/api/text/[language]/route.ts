import { answerText } from "@/lib/text-answer";
import { listCompanyCourses } from "@zoonk/core/brands/lessons/company-courses";
import { getSitePage } from "@zoonk/core/brands/sites/get-site";
import { listSiteProducts } from "@zoonk/core/brands/sites/site-content";
import { writeSiteMarkdown } from "@zoonk/learner-web/company/page-markdown";

export async function GET(_request: Request, { params }: RouteContext<"/api/text/[language]">) {
  const { language: asked } = await params;

  return answerText(asked, async ({ language, site: { name, organizationId }, toUrl }) => {
    const place = { language, organizationId };

    const [courses, page, products] = await Promise.all([
      listCompanyCourses(place),
      getSitePage(place),
      listSiteProducts(place),
    ]);

    return writeSiteMarkdown({ courses, line: page?.line ?? null, name, products }, toUrl);
  });
}
