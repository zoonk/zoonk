import { CourseShelves } from "@/components/course-shelves";
import { PickScene, PriceScene, WallScene } from "@/components/scene/course-scenes";
import { LessonScene } from "@/components/scene/lesson-scene";
import { SitePage } from "@/components/site-page";
import { TeamBox } from "@/components/team-box";
import { getPageMetadata } from "@/lib/page-metadata";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { formatPrice } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function getCoursesMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page about courses on any subject, in search results.",
      message:
        "Courses for work on any subject: Excel, English, leading a team. Give one to your team and see who finished. If nobody has asked for yours yet, we write it.",
    }),
    href: "/courses",
    title: t({
      description: "The courses page's title in search results.",
      message: "Online courses for your team",
    }),
  });
}

function PickIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the page about courses: a company can choose a course for its people, or people choose. <em> marks the part on its own line.",
        message: "Give one. <em>Or let them pick.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Give one. Or let them pick.”",
        message:
          "Give Excel to Finance by a day. Or let each person learn what they want, where only they see it.",
      })}
      scene={<PickScene />}
      tone="violet"
    />
  );
}

function LessonIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the page about courses: in a lesson people move a drawing and learn from what it does. <em> marks the part on its own line.",
        message: "Move it. <em>See what happens.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Move it. See what happens.”, beside a picture of a lesson.",
        message: "Each lesson is a few minutes of trying things, on any phone.",
      })}
      scene={<LessonScene />}
      tone="sky"
    />
  );
}

function PriceIdea({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { lesson, person } = TEAM_PRICES[currency];

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the page about courses: every course costs the same, whatever its subject. <em> marks the part on its own line.",
        message: "Every subject, <em>one price.</em>",
        values: { em },
      })}
      lead={t({
        description:
          "Under “Every subject, one price.” {person} and {lesson} are prices, such as $5 and $0.60.",
        message:
          "{person} a month for each person, however many courses they take. A lesson that’s already written costs nothing more. A new one is about {lesson}, once.",
        values: {
          lesson: formatPrice(lesson, currency, locale),
          person: formatPrice(person, currency, locale),
        },
      })}
      scene={<PriceScene />}
      tone="peach"
    />
  );
}

export function CoursesPage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/courses" tone="mint">
      <SplitHero
        clip
        scene={<WallScene />}
        title={t.rich({
          description:
            "On the page about courses: a company asks for training on any subject. <em> marks the part on its own line.",
          message: "Type a subject. <em>Get a course.</em>",
          values: { em },
        })}
        tone="mint"
        lead={t({
          description: "Under “Type a subject. Get a course.”",
          message:
            "Every Zoonk course is open to your team. If nobody has asked for yours yet, we write it.",
        })}
      >
        <TeamBox
          currency={currency}
          id="need"
          placeholder={t({
            description:
              "Ends the sentence “Our team needs …”, in the box and as an example to press.",
            message: "better Excel",
          })}
        />
      </SplitHero>
      <CourseShelves />
      <LessonIdea />
      <PickIdea />
      <PriceIdea currency={currency} />
    </SitePage>
  );
}
