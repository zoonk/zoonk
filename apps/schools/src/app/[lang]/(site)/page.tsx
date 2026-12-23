import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The schools' site in search results: what it is and what a school gets.",
      message:
        "Lessons and worksheets for your official curriculum, attendance, tests, grades and messages to families, in one place. Free for teachers.",
    }),
    href: "/",
  });
}

export default async function HomePage() {
  const t = await getExtracted();

  return (
    <SitePage tone="blue">
      <CenterHero
        height={900}
        title={t.rich({
          description:
            "The schools' site's headline: what a school does with it. <em> marks the part on its own line.",
          message: "Run your school. <em>Teach every lesson.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <SchoolBox id="school" />
      </CenterHero>
    </SitePage>
  );
}
