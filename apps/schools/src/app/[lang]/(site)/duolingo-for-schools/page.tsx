import { Cast, Piece } from "@/components/site/pieces";
import { Questions } from "@/components/site/questions";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link, getPathname } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Say, Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { ChevronRightIcon } from "lucide-react";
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
        "Duolingo for Schools closes on July 31, 2027. Bring your classes to Zoonk with the reports you already have: weekly minutes, each student’s own level, and who did it.",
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

async function MondayIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "What students do the first Monday after their class moved: they go on with the language. <em> marks the part on its own line.",
        message: "On Monday, <em>they keep going.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “On Monday, they keep going.”",
        message:
          "Each student opens the next lesson, at their own place. You can move anyone ahead or back.",
      })}
      scene={
        <Scene height={700} phone={490}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A student’s Spanish: the next lesson, a button to start it and the week’s minutes.",
            })}
            at={[110, 60, 380, -4]}
            cut={500}
            name="languageStudent"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

async function MinutesIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "A teacher asks a class for some minutes of practice each week and sees who did them. <em> marks the part on its own line.",
        message: "20 minutes a week. <em>See who did it.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “20 minutes a week. See who did it.”",
        message:
          "Set it once for the class, or for a few students. It starts again every week, with nothing to grade, and you can download it all for your records.",
      })}
      scene={
        <Scene height={800} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A Spanish class’s week: each student’s minutes, with a check on who did them.",
            })}
            at={[110, 60, 380, 4]}
            cut={600}
            name="language"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

async function WayInIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "Students log in with their class's code and a printed card, so nobody makes accounts for them. <em> marks the part on its own line.",
        message: "A code and a card. <em>They’re in.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “A code and a card. They’re in.”",
        message:
          "No accounts to make and no passwords. Students can use an email of their own, but nobody needs one. And nobody sees an ad.",
      })}
      scene={
        <Scene height={760} phone={530}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The code a class logs in with, and a button to print the students’ cards.",
            })}
            at={[110, 60, 380, -4]}
            cut={560}
            name="keys"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="violet"
    />
  );
}

async function SamePlaceIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "Beside the language, a teacher has the rest of their class here too. <em> marks the part on its own line.",
        message: "More than <em>the language.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “More than the language.”",
        message: "Attendance, grades and messages to families are in the same place.",
      })}
      scene={
        <Scene height={780} phone={540}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Taking attendance by tapping who’s away.",
            })}
            at={[110, 60, 380, 4]}
            cut={600}
            name="attendance"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

async function LeftBehind() {
  const t = await getExtracted();

  return (
    <Say>
      {t.rich({
        description:
          "What a class leaves in Duolingo, said plainly, and what finds a student's level instead. <back> marks the sentence that steps back, and the next one answers it.",
        message:
          "<back>Points, streaks and levels don’t come along.</back> A short check finds where each student is.",
        values: { back },
      })}
    </Say>
  );
}

async function PriceIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "Said plainly to a teacher who paid nothing for Duolingo for Schools. <em> marks the part on its own line.",
        message: "Theirs was free. <em>Ours has a price.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Theirs was free. Ours has a price.”",
        message:
          "You pay for each student, by the month, and stop any month. Teachers and families cost nothing.",
      })}
      scene={
        <Scene height={420} phone={300}>
          <Cast at={[170, 60, 260, -4]} name="zu-think" phone={[115, 30, 160, -4]} />
        </Scene>
      }
      tone="mint"
    >
      <Link className="st-more st-idea-link" href="/pricing">
        {t({ description: "Leads to the prices page.", message: "See the prices" })}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}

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
              "To let students log in, yes: send your principal the page on how we protect them, and the prices. You can bring your classes and look around before that. In the United States, a teacher can also start alone with students of 13 and older, once a colleague at the same school says yes and we’ve checked both.",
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
          <Scene height={780} phone={550}>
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
