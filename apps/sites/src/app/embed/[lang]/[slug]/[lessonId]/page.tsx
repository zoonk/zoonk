import { CompanyLook } from "@/components/company-look";
import { GoneLesson } from "@/components/gone-lesson";
import { getEmbeddedLesson } from "@zoonk/core/brands/lessons/embed/get-embedded-lesson";
import { getSite } from "@zoonk/core/brands/sites/get-site";
import { EmbeddedLesson } from "@zoonk/learner-web/company/embedded-lesson";

type Props = PageProps<"/embed/[lang]/[slug]/[lessonId]">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

/** Each lesson's page is written on its first visit and kept until its company changes something. */
export function generateStaticParams() {
  return [{ lessonId: "-", slug: "-" }];
}

export default async function EmbedPage({ params }: Props) {
  const { lessonId, slug } = await params;
  const site = await getSite(`${slug}.zoonk.app`);

  const lesson =
    site && (await getEmbeddedLesson({ lessonId, organizationId: site.organizationId }));

  return (
    <CompanyLook>
      {lesson ? (
        <EmbeddedLesson brandSlug={site.slug} lesson={lesson} />
      ) : (
        <GoneLesson company={site} />
      )}
    </CompanyLook>
  );
}
