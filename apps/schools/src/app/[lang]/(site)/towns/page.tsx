import { getCodePiece, showsCards } from "@/components/site/own-place";
import { Piece } from "@/components/site/pieces";
import { Questions } from "@/components/site/questions";
import { SheetScene } from "@/components/site/scenes";
import { SitePage } from "@/components/site/site-page";
import { TALK_HREF, TalkField } from "@/components/site/talk-field";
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
      description: "The page for towns, districts and school networks in search results.",
      message:
        "One contract for every school in a town, a district or a network: lessons for your curriculum, attendance, tests, grades and messages to families. Pay by invoice.",
    }),
    href: "/towns",
    title: t({
      description:
        "The title of the page for a town, a district or a network of schools, in search results and the browser tab.",
      message: "For towns and school networks",
    }),
  });
}

/** The page's one action: a town buys by talking to us, never at a checkout. */
async function TalkToUs() {
  const t = await getExtracted();

  return (
    <a className="st-button st-card" href={TALK_HREF}>
      {t({
        description: "[talk-link] Leads to the form that writes to Zoonk's team.",
        message: "Talk to us",
      })}
    </a>
  );
}

async function TownQuestions() {
  const t = await getExtracted();

  return (
    <Questions
      items={[
        {
          answer: t({
            description: "Answers “How do we start?” on the page for towns.",
            message:
              "Tell us which schools and how many students. We send a contract, you sign it, and your schools can start. You pay by invoice.",
          }),
          question: t({
            description: "A town asks how it buys the product for its schools.",
            message: "How do we start?",
          }),
        },
        {
          answer: t({
            description:
              "Answers “Does it handle enrollment, meals and transport?” on the page for towns.",
            message:
              "Not yet. Today it covers teaching, attendance, tests, grades and families. Keep the system you use for the rest.",
          }),
          question: t("Does it handle enrollment, meals and transport?"),
        },
        {
          answer: t({
            description:
              "Answers “Can the education office see every school at once?” on the page for towns.",
            message:
              "Yes. Every morning the office sees how many students came to each school, and which school needs a call. It can give every school the same test and compare each grade’s results. It never sees a student’s name.",
          }),
          question: t("Can the education office see every school at once?"),
        },
        {
          answer: t({
            description: "Answers “Our schools have few computers.” on the page for towns.",
            message:
              "They’re enough. Students can use their own phones, share the computers or tablets you have, or answer on paper that the teacher’s phone reads.",
          }),
          question: t({
            description: "A worry a town brings, said as a statement.",
            message: "Our schools have few computers.",
          }),
        },
      ]}
    />
  );
}

async function TownClosing() {
  const t = await getExtracted();

  return (
    <TalkField
      title={t.rich({
        description:
          "On the prices page, over the form that writes to us: for a school that wants a contract, an invoice or a price of its own. <em> marks the part on its own line.",
        message: "Need a contract? <em>Talk to us.</em>",
        values: { em },
      })}
      who={t({
        description: "A field on the page for towns: who the schools belong to.",
        message: "Town, district or network",
      })}
    />
  );
}

export default async function TownsPage() {
  const [t, codePiece, hasCards] = await Promise.all([
    getExtracted(),
    getCodePiece(),
    showsCards(),
  ]);

  return (
    <SitePage closing={<TownClosing />} current="/towns" tone="violet">
      <SplitHero
        lead={t({
          description: "Under “Every school. One page.” on the page for towns.",
          message:
            "See who came today, how each grade is learning and which school needs you, in every school of your town, district or network. One contract covers them all.",
        })}
        scene={
          <Scene height={720} phone={500}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message:
                  "A town’s morning: who came to each school, and the one that hasn’t taken attendance.",
              })}
              at={[130, 60, 380, 4]}
              cut={520}
              eager
              name="town"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The headline of the page for towns: they see all their schools at once. <em> marks the part on its own line.",
          message: "Every school. <em>One page.</em>",
          values: { em },
        })}
        tone="violet"
      >
        <div className="mt-9">
          <TalkToUs />
        </div>
      </SplitHero>
      <IdeaField
        flip
        headline={t.rich({
          description:
            "On the page for towns: what each teacher gets, whatever their school has. <em> marks the part on its own line.",
          message: "The same good class <em>in every school.</em>",
          values: { em },
        })}
        lead={t({
          description: "Under “The same good class in every school.”",
          message:
            "Every teacher starts from your official curriculum, with a lesson, an activity, a worksheet and a check for each code.",
        })}
        scene={
          <Scene height={800} phone={560}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A lesson plan for one code of the official curriculum, ready to teach.",
              })}
              at={[100, 60, 380, -4]}
              cut={560}
              name={codePiece}
              phone={[50, 20, 290, -4]}
            />
          </Scene>
        }
        tone="paper"
      />
      <IdeaField
        headline={t.rich({
          description:
            "A class without tablets answers with paper cards or sheets, or needs little equipment. <em> marks the part on its own line.",
          message: "No tablets? <em>No problem.</em>",
          values: { em },
        })}
        lead={t({
          description: "Under “No tablets? No problem.” on the page for towns",
          message: "Attendance needs only a teacher’s phone. Tests on paper need a printer too.",
        })}
        scene={
          hasCards ? (
            <Scene height={860} phone={625}>
              <Piece
                alt={t({
                  description: "Describes a picture for people who can't see it.",
                  message: "A phone reading the paper cards a class holds up.",
                })}
                at={[110, 60, 370, 4]}
                name="cards"
                phone={[50, 20, 270, 4]}
              />
            </Scene>
          ) : (
            <SheetScene />
          )
        }
        tone="sky"
      />
      <IdeaField
        flip
        headline={t.rich({
          description:
            "On the page for towns: each school's students come from the lists the town has. <em> marks the part on its own line.",
          message: "Send your lists. <em>We’ll do the rest.</em>",
          values: { em },
        })}
        lead={t({
          description: "Under “Send your lists. We’ll do the rest.”",
          message:
            "Bringing in students and classes, and teaching your teams online, is part of the price.",
        })}
        scene={
          <Scene height={640} phone={440}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A list that was read: 412 students, and two questions.",
              })}
              at={[110, 50, 340, -4]}
              cut={520}
              name="list"
              phone={[70, 10, 250, -4]}
            />
          </Scene>
        }
        tone="peach"
      />
      <TownQuestions />
    </SitePage>
  );
}
