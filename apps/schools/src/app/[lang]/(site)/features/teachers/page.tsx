import { LanguageIdea } from "@/components/site/language-idea";
import { showsCards } from "@/components/site/own-place";
import { PersonPosters } from "@/components/site/person-posters";
import { Piece } from "@/components/site/pieces";
import { PaperScene, SheetScene } from "@/components/site/scenes";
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
        "Type a curriculum code and get a lesson plan, an activity, a worksheet and a quick check. Take attendance in taps, grade paper tests with your phone and teach a language.",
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
          "Attendance starts with everyone as here, so a teacher taps only the ones who are away. Keep the number. <em> marks the part on its own line.",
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
              message: "Taking attendance by tapping who’s away.",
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
  const t = await getExtracted();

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
          "Make a test from what you taught, or pick questions by code. Your phone reads each sheet and stops only when a mark isn’t clear.",
      })}
      scene={<PaperScene />}
      tone="violet"
    />
  );
}

async function GiveIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A teacher gives a class something to do in two presses: what it is, then the button that sends it. <em> marks the part on its own line.",
        message: "Give work <em>in two taps.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Give work in two taps.”",
        message:
          "A lesson, a test, something to write or something to hand in. Who it’s for and the day are already filled in, so you only change what’s different.",
      })}
      scene={
        <Scene height={760} phone={530}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "What a class can do next: a lesson, a test, writing or something to hand in.",
            })}
            at={[110, 60, 380, -4]}
            cut={560}
            name="give"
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
      <GiveIdea />
      <LanguageIdea tone="mint" />
      <ExamIdea flip tone="blue" />
      <PersonPosters except="/features/teachers" />
    </SitePage>
  );
}
