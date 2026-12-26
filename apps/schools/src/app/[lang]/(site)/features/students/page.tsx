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
      description: "The page for students in search results.",
      message:
        "Today’s lesson, homework and tests on one page. Students learn by trying things, get told why after each answer, and can ask an adult at school to talk.",
    }),
    href: "/features/students",
    title: t({
      description: "The title of the page for students, in search results and the browser tab.",
      message: "Lessons and homework for students",
    }),
  });
}

async function LessonIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "Students learn by moving and working things out, not by reading first. <em> marks the part on its own line.",
        message: "Try it. <em>Then it makes sense.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Try it. Then it makes sense.”",
        message:
          "Lessons give them something to move, draw or work out, and say why after each answer.",
      })}
      scene={
        <Scene height={860} phone={665}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A lesson where a student mixes paint until two greens match.",
            })}
            at={[110, 60, 380, -4]}
            name="lesson"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

async function SignInIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "Children sign in without an email address or a password to remember. <em> marks the part on its own line.",
        message: "No email. <em>No password.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “No email. No password.”",
        message: "They log in with a printed card, or with their number and their pictures.",
      })}
      scene={
        <Scene height={760} phone={540}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A child logging in by picking their pictures.",
            })}
            at={[110, 60, 380, 4]}
            cut={580}
            name="pictures"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="mint"
    />
  );
}

async function GoalIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A class works toward one shared goal each week, with nobody ranked. <em> marks the part on its own line.",
        message: "One goal. <em>The whole class.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “One goal. The whole class.”",
        message:
          "Every right answer moves everyone closer. There’s no ranking, and nobody sees who did what.",
      })}
      scene={
        <Scene height={600} phone={420}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A student’s work done for the day, and the class close to its goal.",
            })}
            at={[110, 60, 380, -4]}
            cut={430}
            name="goal"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

async function TalkIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "A student can ask for an adult at school from any page. <em> marks the part on its own line.",
        message: "Something wrong? <em>Someone listens.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Something wrong? Someone listens.”",
        message:
          "From any page, a student can ask for an adult at school to come and find them, without saying why.",
      })}
      scene={
        <Scene height={860} phone={625}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A page where a student asks an adult at school to find them.",
            })}
            at={[70, 60, 370, -4]}
            name="talk"
            phone={[50, 20, 270, -4]}
          />
        </Scene>
      }
      tone="violet"
    />
  );
}

export default async function StudentsPage() {
  const t = await getExtracted();

  return (
    <SitePage current="/features" tone="blue">
      <SplitHero
        lead={t({
          description: "Under “Open it. Know what’s next.”",
          message: "The class’s lesson comes first, then what’s due and when the tests are.",
        })}
        scene={
          <Scene height={800} phone={560}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A student’s day: a math lesson, homework and a test.",
              })}
              at={[110, 60, 380, 4]}
              cut={612}
              eager
              name="student"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "A student opens the app and sees the class's lesson, then what's due. <em> marks the part on its own line.",
          message: "Open it. <em>Know what’s next.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <SchoolBox id="school" />
      </SplitHero>
      <LessonIdea />
      <SignInIdea />
      <GoalIdea />
      <TalkIdea />
      <PersonPosters except="/features/students" />
    </SitePage>
  );
}
