import {
  LeftBehind,
  MinutesIdea,
  MondayIdea,
  PriceIdea,
  SamePlaceIdea,
  WayInIdea,
} from "@/components/site/duolingo-ideas";
import { Piece } from "@/components/site/pieces";
import { Questions } from "@/components/site/questions";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";

export const ensureStatic = "navigation";

/** Duolingo's own page on the closing, which only it can change. */
const NOTICE_URL = "https://duolingoschools.zendesk.com/hc/en-us/articles/44824545841805";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description:
        "In search results, for a language teacher looking for what to use once Duolingo for Schools closes. Use the words teachers search for.",
      message:
        "Duolingo for Schools closes on July 31, 2027. Bring your classes to Zoonk with its own reports. Each student goes on at their own level, and you see who did their minutes each week.",
    }),
    href: "/duolingo-for-schools",
    title: t({
      description:
        "The title in search results and the browser tab. Use the words teachers type when they look for something to use in place of Duolingo for Schools.",
      message: "Duolingo for Schools alternative for your classes",
    }),
  });
}

const notice = (chunks: ReactNode) => (
  <a className="underline underline-offset-4" href={NOTICE_URL}>
    {chunks}
  </a>
);

async function TeacherQuestions() {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <Questions
      items={[
        {
          answer: t({
            description:
              "Answers “Are my students old enough?” on the page about Duolingo for Schools.",
            message:
              "The language lessons are for students of 11 and older, and a university class gets a course for adults. Younger students can use everything else.",
          }),
          question: t({
            description: "A language teacher asks if their students' age is allowed.",
            message: "Are my students old enough?",
          }),
        },
        {
          answer: t({
            description:
              "Answers “Does my school have to sign?” on the page about Duolingo for Schools.",
            message:
              "You can bring your classes and look around on your own. Before students log in, your school signs: send your principal this page on how we protect them, and the prices. In the United States and Brazil you can also start alone with students of 13 or older, and at a university with everyone, once a colleague there says yes and we’ve checked you both.",
          }),
          link: {
            href: getPathname({ href: "/safety", locale }),
            label: t({
              description: "Leads to how students and their data are protected.",
              message: "How we protect students",
            }),
          },
          question: t({
            description:
              "A language teacher asks if their school has to sign an agreement before students use it.",
            message: "Does my school have to sign?",
          }),
        },
        {
          answer: t({
            description:
              "Answers “Which languages can they learn?” on the page about Duolingo for Schools.",
            message:
              "Spanish, English, French, German, Italian, Portuguese and many more. Each class has its own, and a class can learn more than one.",
          }),
          question: t("Which languages can they learn?"),
        },
      ]}
    />
  );
}

export default async function DuolingoForSchoolsPage() {
  const t = await getExtracted();

  return (
    <SitePage current="/features" tone="mint">
      <SplitHero
        lead={t.rich({
          description:
            "Under “Bring your classes from Duolingo.” <notice> is a link to Duolingo's own page on the closing. Keep the date.",
          message:
            "Duolingo for Schools <notice>closes on July 31, 2027</notice>. Download each class’s report there and give them to Zoonk. Your classes come back with every student’s name and the language they’re learning.",
          values: { notice },
        })}
        scene={
          <Scene height={860} phone={650}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message:
                  "Four language classes read from Duolingo’s reports, with the students in each and a button to add everyone.",
              })}
              at={[110, 60, 380, 4]}
              eager
              name="duolingo"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The headline of the page for teachers whose classes are in Duolingo for Schools, which is closing. <em> marks the part on its own line.",
          message: "Bring your classes <em>from Duolingo.</em>",
          values: { em },
        })}
        tone="mint"
      >
        <SchoolBox id="school" />
      </SplitHero>
      <MondayIdea />
      <MinutesIdea />
      <WayInIdea />
      <SamePlaceIdea />
      <LeftBehind />
      <PriceIdea />
      <TeacherQuestions />
    </SitePage>
  );
}
