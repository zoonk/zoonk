import { PersonPosters } from "@/components/site/person-posters";
import { Cast, Piece } from "@/components/site/pieces";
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
      description: "The page for principals in search results.",
      message:
        "See which families to call, which classes haven’t taken attendance and which grade needs help. Bring your student list from any file and keep your own rules.",
    }),
    href: "/features/principals",
    title: t({
      description: "The title of the page for principals, in search results and the browser tab.",
      message: "Attendance, results and reports for principals",
    }),
  });
}

async function AskIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A principal types a question about the school and gets the answer from its records. <em> marks the part on its own line.",
        message: "Ask in your words. <em>Get the number.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Ask in your words. Get the number.”",
        message:
          "The answer comes from your school’s records, never from a guess, and you can take the table with you.",
      })}
      scene={
        <Scene height={800} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A question about grades, answered with a chart.",
            })}
            at={[110, 60, 380, -4]}
            cut={612}
            name="ask"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

async function ListIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "A school gives us its list of students in any file. <em> marks the part on its own line.",
        message: "Bring any list. <em>We’ll read it.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Bring any list. We’ll read it.”",
        message:
          "A spreadsheet, a PDF, or names you paste. We ask only about the doubts, and you can undo it.",
      })}
      scene={
        <Scene height={640} phone={440}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A list that was read: 412 students, and two questions.",
            })}
            at={[100, 60, 400, 4]}
            cut={400}
            name="list"
            phone={[50, 20, 290, 4]}
          />
          <Cast at={[500, 400, 150, 6]} layer={4} name="zu-think" phone={[14, 330, 96, -6]} />
        </Scene>
      }
      tone="mint"
    />
  );
}

async function RulesIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A school's grades, terms and marks follow its country, and it can change them. <em> marks the part on its own line.",
        message: "Your rules. <em>Already filled in.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Your rules. Already filled in.”",
        message:
          "Grade levels, grading and terms start the way your country does them. Change any line that’s different at your school.",
      })}
      scene={
        <Scene height={660} phone={450}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A school’s place, curriculum, grade levels, grading and terms, each open to change.",
            })}
            at={[110, 60, 380, -4]}
            cut={410}
            name="rules"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

async function AiIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "A school chooses, grade by grade, what artificial intelligence may do. <em> marks the part on its own line.",
        message: "You decide <em>what AI does.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “You decide what AI does.”",
        message:
          "It’s off for students until you turn it on, grade by grade. It never gives a final grade or labels a child.",
      })}
      scene={
        <Scene height={820} phone={580}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What AI may and may never do in the school.",
            })}
            at={[110, 60, 380, 4]}
            cut={660}
            name="ai"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

export default async function PrincipalsPage() {
  const t = await getExtracted();

  return (
    <SitePage current="/features" tone="violet">
      <SplitHero
        lead={t({
          description: "Under “See who needs you before the bell.”",
          message:
            "Which child nobody has heard about, which classes haven’t taken attendance and which plans are waiting for you.",
        })}
        scene={
          <Scene height={800} phone={560}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A principal’s morning: a family to call, then what’s waiting.",
              })}
              at={[110, 60, 380, 4]}
              cut={625}
              eager
              name="principal"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "What a principal sees in the morning, before classes start. <em> marks the part on its own line.",
          message: "See who needs you <em>before the bell.</em>",
          values: { em },
        })}
        tone="violet"
      >
        <SchoolBox id="school" />
      </SplitHero>
      <AskIdea />
      <ListIdea />
      <RulesIdea />
      <AiIdea />
      <PersonPosters except="/features/principals" />
    </SitePage>
  );
}
