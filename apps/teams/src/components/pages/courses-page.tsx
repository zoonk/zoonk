import { CourseShelves } from "@/components/course-shelves";
import { Piece } from "@/components/pieces";
import { SitePage } from "@/components/site-page";
import { TeamBox } from "@/components/team-box";
import { getPageMetadata } from "@/lib/page-metadata";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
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
          "Give Excel to Finance with a date, like any course of your own. Or leave the door open, and each person learns what they want in a space only they see.",
      })}
      scene={
        <Scene height={860} phone={620}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What a company gave one person, and by when.",
            })}
            at={[0, 70, 330, -5]}
            cut={665}
            name="courses"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Somebody’s own space, where they type anything they want to learn.",
            })}
            at={[280, 200, 330, 4]}
            cut={630}
            layer={3}
            name="ownCourses"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
      tone="violet"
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
      scene={
        <Scene height={820} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A month’s bill: the people, and the new lessons and practice.",
            })}
            at={[90, 60, 390, -4]}
            cut={605}
            name="billing"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

/** Any subject, for a whole company. */
export function CoursesPage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/courses" tone="mint">
      <SplitHero
        clip
        scene={
          <Scene height={780} phone={425}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "Courses a company can give, by kind of work.",
              })}
              at={[150, 50, 380, 4]}
              cut={705}
              eager
              name="zoonkCourses"
              phone={[70, 20, 250, 4]}
            />
          </Scene>
        }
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
      <PickIdea />
      <PriceIdea currency={currency} />
    </SitePage>
  );
}
