import { PersonPosters } from "@/components/site/person-posters";
import { Piece } from "@/components/site/pieces";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page for families in search results.",
      message:
        "Families get messages, absences and reports from school with no app and no password, in the language they read, for all their children on one page.",
    }),
    href: "/features/families",
    title: t({
      description: "The title of the page for families, in search results and the browser tab.",
      message: "School messages and reports for families",
    }),
  });
}

async function AbsenceIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A family is told when their child didn't arrive at school. <em> marks the part on its own line.",
        message: "Not at school? <em>Families know at once.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Not at school? Families know at once.”",
        message: "The message says which child, and one tap tells the teacher what happened.",
      })}
      scene={
        <Scene height={700} phone={490}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What happened, with three answers to tap.",
            })}
            at={[110, 60, 380, -4]}
            cut={485}
            name="absence"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

async function ReportIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "A child's school report can be read or listened to. <em> marks the part on its own line.",
        message: "A report <em>they can hear.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “A report they can hear.”, about families",
        message:
          "In plain words, in the language they read, with one thing to try at home this week.",
      })}
      scene={
        <Scene height={820} phone={580}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A child’s report in plain Spanish, with something to try at home.",
            })}
            at={[110, 60, 380, 4]}
            cut={665}
            name="report"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

async function MeetingIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A family picks one of the times a teacher offers to talk. <em> marks the part on its own line.",
        message: "Pick a time. <em>Meet the teacher.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Pick a time. Meet the teacher.”",
        message: "The teacher offers times, and each family chooses the one that fits their day.",
      })}
      scene={
        <Scene height={740} phone={520}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A family choosing a time to talk with a teacher.",
            })}
            at={[110, 60, 380, -4]}
            cut={540}
            name="meeting"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

export default async function FamiliesPage() {
  const t = await getExtracted();

  return (
    <SitePage current="/features" tone="mint">
      <SplitHero
        lead={t({
          description: "Under “All their children. One page.”, about families",
          message:
            "A family opens it from a message, with no app and no password, even with children in different schools.",
        })}
        scene={
          <Scene height={780} phone={540}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A parent’s page with two children in two schools.",
              })}
              at={[110, 60, 380, 4]}
              cut={585}
              eager
              name="family"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "A parent's page has every child on it, even when they go to different schools. <em> marks the part on its own line.",
          message: "All their children. <em>One page.</em>",
          values: { em },
        })}
        tone="mint"
      >
        <SchoolBox id="school" />
      </SplitHero>
      <AbsenceIdea />
      <ReportIdea />
      <MeetingIdea />
      <PersonPosters except="/features/families" />
    </SitePage>
  );
}
