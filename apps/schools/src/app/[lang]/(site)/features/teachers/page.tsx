import { showsCards } from "@/components/site/own-place";
import { ResultsScene, SheetScene } from "@/components/site/paper-check";
import { PersonPosters } from "@/components/site/person-posters";
import { Piece } from "@/components/site/pieces";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { ExamIdea, RecordIdea } from "@/components/site/work-ideas";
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
      description: "The page for teachers in search results.",
      message:
        "Type a curriculum code and get a lesson plan, an activity, a worksheet and a quick check. Take attendance in taps and grade paper tests with your phone.",
    }),
    href: "/features/teachers",
    title: t({
      description: "The title of the page for teachers, in search results and the browser tab.",
      message: "Lesson plans, attendance and grading for teachers",
    }),
  });
}

async function CardsIdea() {
  const [t, hasCards] = await Promise.all([getExtracted(), showsCards()]);

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "The whole class answers a question by holding up printed cards. <em> marks the part on its own line.",
        message: "Everyone answers. <em>On paper.</em>",
        values: { em },
      })}
      lead={
        hasCards
          ? t({
              description: "Under “Everyone answers. On paper.”",
              message:
                "Print one card for each student. Your phone reads the whole class at once, and no picture is kept.",
            })
          : t({
              description: "Under “Everyone answers. On paper.”, where a class answers on a sheet",
              message:
                "Print one short sheet for each student. Your phone reads the whole pile, and no picture of a page is kept.",
            })
      }
      scene={
        hasCards ? (
          <Scene height={860} phone={625}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A phone reading the paper cards a class holds up.",
              })}
              at={[60, 60, 370, 4]}
              name="cards"
              phone={[50, 20, 270, 4]}
            />
          </Scene>
        ) : (
          <SheetScene />
        )
      }
      tone="paper"
    />
  );
}

async function AttendanceIdea() {
  const [t, hasCards] = await Promise.all([getExtracted(), showsCards()]);

  return (
    <IdeaField
      headline={t.rich({
        description:
          "Attendance starts with everyone as here, so a teacher taps only the ones who are missing. Keep the number. <em> marks the part on its own line.",
        message: "24 students. <em>Two taps.</em>",
        values: { em },
      })}
      lead={
        hasCards
          ? t({
              description:
                "Under “24 students. Two taps.”, where each student also has a paper card to hold up",
              message:
                "Everyone starts as here, so you tap only who isn’t. Or they hold up their cards, and your phone marks who’s here. It works with no signal.",
            })
          : t({
              description: "Under “24 students. Two taps.”",
              message:
                "Everyone starts as here, so you tap only who isn’t. With no signal, it saves on your phone and sends itself later.",
            })
      }
      scene={
        <Scene height={780} phone={540}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Taking attendance by tapping who is missing.",
            })}
            at={[110, 60, 380, -4]}
            cut={645}
            name="attendance"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

async function PaperIdea() {
  const [t, hasCards] = await Promise.all([getExtracted(), showsCards()]);

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A phone reads a pile of paper tests, and the teacher sees what the class didn't learn. <em> marks the part on its own line.",
        message: "Point at the pile. <em>See what to teach again.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Point at the pile. See what to teach again.”",
        message:
          "Make a test from what you taught. Your phone reads each sheet and stops only when a mark isn’t clear.",
      })}
      scene={
        hasCards ? (
          <Scene height={880} phone={640}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A phone reading a paper test.",
              })}
              at={[0, 80, 330, -5]}
              name="paper"
              phone={[14, 20, 220, -5]}
            />
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "The test’s results, with the question to teach again first.",
              })}
              at={[280, 200, 330, 4]}
              cut={652}
              layer={3}
              name="results"
              phone={[156, 180, 215, 4]}
            />
          </Scene>
        ) : (
          <ResultsScene />
        )
      }
      tone="violet"
    />
  );
}

async function WritingIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A teacher finds things for the class to write, each ready to give. <em> marks the part on its own line.",
        message: "Something to write. <em>Ready to give.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Something to write. Ready to give.”",
        message: "What to ask, what to read first and a sheet to print, for your grade.",
      })}
      scene={
        <Scene height={670} phone={470}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A writing task with a short text to read before it.",
            })}
            at={[110, 60, 380, -4]}
            cut={510}
            name="writing"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export default async function TeachersPage() {
  const t = await getExtracted();

  return (
    <SitePage current="/features" tone="sky">
      <SplitHero
        lead={t({
          description: "Under “Your plan is ready. So is the worksheet.”",
          message:
            "Type a curriculum code or a topic. Get the whole class, minute by minute, and change any part of it.",
        })}
        scene={
          <Scene height={820} phone={580}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A class planned minute by minute, ready to print.",
              })}
              at={[110, 60, 380, 4]}
              cut={680}
              eager
              name="plan"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "A teacher's class comes with its plan and its worksheet already made. <em> marks the part on its own line.",
          message: "Your plan is ready. <em>So is the worksheet.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <SchoolBox id="school" />
      </SplitHero>
      <CardsIdea />
      <AttendanceIdea />
      <PaperIdea />
      <RecordIdea tone="sky" />
      <WritingIdea />
      <ExamIdea tone="mint" />
      <PersonPosters except="/features/teachers" />
    </SitePage>
  );
}
