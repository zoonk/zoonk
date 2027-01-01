import { LanguageIdea } from "@/components/site/language-idea";
import { PersonPosters } from "@/components/site/person-posters";
import { Cast } from "@/components/site/pieces";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The schools' features page in search results.",
      message:
        "What teachers, students, families and principals each do in Zoonk for Schools: plan classes, take attendance, grade tests, read reports and follow results.",
    }),
    href: "/features",
    title: t("Features"),
  });
}

export default async function FeaturesPage() {
  const t = await getExtracted();

  return (
    <SitePage current="/features" tone="peach">
      <CenterHero
        behind={
          <Scene height={640} phone={230} width={1440}>
            <Cast at={[1130, 300, 210, 6]} eager name="zu-proud" phone={[135, 60, 120, 0]} />
          </Scene>
        }
        foot={110}
        height={620}
        title={t.rich({
          description:
            "Over the features of a school's app: each person opens on a screen made for their job. <em> marks the part on its own line.",
          message: "Same school. <em>Your own screen.</em>",
          values: { em },
        })}
        tone="peach"
      >
        <SchoolBox id="school" />
      </CenterHero>
      <PersonPosters />
      <LanguageIdea tone="mint" />
    </SitePage>
  );
}
