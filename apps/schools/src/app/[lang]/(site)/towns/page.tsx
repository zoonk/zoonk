import { showsCards } from "@/components/site/own-place";
import { Piece } from "@/components/site/pieces";
import { Questions } from "@/components/site/questions";
import { SheetScene } from "@/components/site/scenes";
import { SitePage } from "@/components/site/site-page";
import { TalkForm, type TalkWords } from "@/components/site/talk-form";
import { getPageMetadata } from "@/lib/page-metadata";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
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
    <a className="st-button st-card" href="#talk">
      {t({
        description: "The button that starts a conversation between a town and Zoonk.",
        message: "Talk to us",
      })}
    </a>
  );
}

async function getTalkWords(): Promise<TalkWords> {
  const t = await getExtracted();

  return {
    done: t("Thank you. We’ll write to you soon."),
    email: t("Email"),
    failed: t("It wasn’t sent. Try again."),
    name: t("Your name"),
    network: t({
      description: "A field on the page for towns: who the schools belong to.",
      message: "Town, district or network",
    }),
    phone: t("Phone (optional)"),
    role: t({
      description: "A field on the page for towns: the person's job there. It can stay empty.",
      message: "What you do there (optional)",
    }),
    submit: t({ description: "Sends what a town wrote to Zoonk's team.", message: "Send" }),
    words: t({
      description: "A field on the page for towns, for anything else they want to say.",
      message: "Your schools (optional)",
    }),
    wordsHint: t({
      description: "An example in an empty field on the page for towns.",
      message: "14 schools, about 3,000 students. We want to start in February.",
    }),
  };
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
              "Tell us which schools and how many students. We send a contract, you sign it, and every school opens on the same day. You pay by invoice.",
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
              "Yes. Give the same test to every school, follow which classes finished, and see each school’s results. Never a student’s.",
          }),
          question: t("Can the education office see every school at once?"),
        },
        {
          answer: t({
            description: "Answers “Our schools have few computers.” on the page for towns.",
            message:
              "One phone and a printer are enough for a class. Students answer on paper, and the phone reads it.",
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
  const [t, words] = await Promise.all([getExtracted(), getTalkWords()]);

  return (
    <Field aria-labelledby="closing-title" id="talk" tone="violet">
      <div className="st-wrap st-close" data-slot="poster-words">
        <Headline id="closing-title" size="wide">
          {t.rich({
            description:
              "The last line of the page for towns, over the form that writes to us. <em> marks the part on its own line.",
            message: "How many schools <em>do you have?</em>",
            values: { em },
          })}
        </Headline>
        <div className="mt-10">
          <TalkForm words={words} />
        </div>
      </div>
    </Field>
  );
}

export default async function TownsPage() {
  const [t, hasCards] = await Promise.all([getExtracted(), showsCards()]);

  return (
    <SitePage closing={<TownClosing />} current="/towns" tone="violet">
      <SplitHero
        lead={t({
          description: "Under “One contract. Every school.” on the page for towns.",
          message:
            "Lessons for your curriculum, attendance, tests, grades and messages to families, in every school of your town, district or network.",
        })}
        scene={
          <Scene height={720} phone={500}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A town’s contract: 14 schools, one plan and its invoices.",
              })}
              at={[130, 60, 380, 4]}
              cut={520}
              eager
              name="contract"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The headline of the page for towns: they sign once for all their schools. <em> marks the part on its own line.",
          message: "One contract. <em>Every school.</em>",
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
            "Every teacher starts from your official curriculum. For students aged 8 and up, each code has a lesson, an activity, a worksheet and a check.",
        })}
        scene={
          <Scene height={800} phone={560}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A class ready to teach for a code of Brazil’s curriculum.",
              })}
              at={[100, 60, 380, -4]}
              cut={560}
              name="codeBr"
              phone={[50, 20, 290, -4]}
            />
          </Scene>
        }
        tone="paper"
      />
      <IdeaField
        headline={t.rich({
          description:
            "On the page for towns: a class needs little equipment. <em> marks the part on its own line.",
          message: "One phone <em>is enough.</em>",
          values: { em },
        })}
        lead={t({
          description: "Under “One phone is enough.”",
          message:
            "Attendance, and questions and tests on paper, need a teacher’s phone and a printer. Tablets help, and nobody waits for them.",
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
              at={[80, 60, 400, -4]}
              cut={400}
              name="list"
              phone={[50, 20, 290, -4]}
            />
          </Scene>
        }
        tone="peach"
      />
      <TownQuestions />
    </SitePage>
  );
}
