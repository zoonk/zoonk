import { Piece } from "@/components/site/pieces";
import { Questions } from "@/components/site/questions";
import { SitePage } from "@/components/site/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import {
  BanIcon,
  EyeOffIcon,
  FileClockIcon,
  GraduationCapIcon,
  type LucideIcon,
  ShieldCheckIcon,
  ToggleLeftIcon,
} from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page on student safety and data in search results.",
      message:
        "How Zoonk for Schools protects students and their data: no ads, nothing sold, no AI trained on their work, and none for students until the school turns it on.",
    }),
    href: "/safety",
    title: t({
      description:
        "The title of the page on how students and their data are protected, in search results and the browser tab.",
      message: "Student safety and data",
    }),
  });
}

function Promise({
  children,
  icon: Icon,
  title,
}: {
  children: string;
  icon: LucideIcon;
  title: string;
}) {
  return (
    <li>
      <Icon aria-hidden="true" />
      <h2>{title}</h2>
      <p>{children}</p>
    </li>
  );
}

async function Promises() {
  const t = await getExtracted();

  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <ul className="schools-promises">
          <Promise icon={BanIcon} title={t("No ads. Nothing sold.")}>
            {t("Students and families never see an ad, and we never sell anything about them.")}
          </Promise>
          <Promise icon={ShieldCheckIcon} title={t("Never used to train AI.")}>
            {t("What a student writes, says or gets wrong never teaches a model.")}
          </Promise>
          <Promise icon={ToggleLeftIcon} title={t("Your school turns AI on.")}>
            {t(
              "Until then, nothing answers a student or reads their work. Only speaking exercises listen from the start, and we keep no recording. A family can say no for their child.",
            )}
          </Promise>
          <Promise icon={GraduationCapIcon} title={t("A person decides.")}>
            {t("No computer gives a final grade or puts a label on a child.")}
          </Promise>
          <Promise icon={EyeOffIcon} title={t("No faces. No tracking.")}>
            {t("We don’t recognize faces, read emotions or follow where anyone is.")}
          </Promise>
          <Promise icon={FileClockIcon} title={t("Everything on record.")}>
            {t(
              "Your school sees who changed a student’s record, and who opened its private parts, such as health and custody. Nobody can edit that list.",
            )}
          </Promise>
        </ul>
      </div>
    </Field>
  );
}

async function SafetyQuestions() {
  const t = await getExtracted();

  return (
    <Questions
      items={[
        {
          answer: t({
            description: "Answers “Does a child need an email or a phone?”",
            message:
              "No, but they can use them. Lessons open on their own phone, or on a computer or tablet at school. Students log in with their class’s code and a printed card or pictures, or with an email of their own, once their school writes it down for them.",
          }),
          question: t("Does a child need an email or a phone?"),
        },
        {
          answer: t({
            description: "Answers “Can a teacher start without the school?”",
            message:
              "Yes, with their classes and no student logins. In Brazil and the United States, students of 13 or older can log in too, and at a university anyone can, once a colleague at the same place says yes and we’ve checked both. Then we keep first names, logins, their work, who was in class and the teacher’s notes, never birth dates, families or photos. AI stays off for anyone under 18. Younger students wait for the school.",
          }),
          question: t({
            description: "A parent or a teacher asks if one teacher can use it alone.",
            message: "Can a teacher start without the school?",
          }),
        },
        {
          answer: t({
            description: "Answers “Who can see a student's records?”",
            message:
              "Only the people your school gives a role to, and only the part that role needs: a teacher sees their own classes. When someone leaves, their access ends at once.",
          }),
          question: t("Who can see a student’s records?"),
        },
        {
          answer: t({
            description: "Answers “What if a message to a family is forwarded?”",
            message:
              "The link shows that one message. Anything else about the child asks for a code sent to that adult’s own phone or email. If the school says an adult may no longer see a child, their links stop working at once.",
          }),
          question: t("What if a message to a family is forwarded?"),
        },
        {
          answer: t({
            description: "Answers “Does AI read our messages to families?”",
            message:
              "Only to translate them, to write down what a family said out loud, or to read a message to them. Names are taken out of everything written first, and your school can turn it off.",
          }),
          question: t("Does AI read our messages to families?"),
        },
        {
          answer: t({
            description: "Answers “What does the camera keep?”",
            message:
              "Only what someone chooses to keep: a student’s photo of their own page, or a teacher’s photo of the board, which opens only for that class and whoever leads the school. Paper answers are read on the teacher’s phone. When a test asks for words, only what the student wrote is kept, as their work.",
          }),
          question: t({
            description:
              "A parent asks about the phone camera that reads what a class answered on paper.",
            message: "What does the camera keep?",
          }),
        },
        {
          answer: t({
            description: "Answers “Do you keep recordings of children?”",
            message:
              "Only one a student records to hand in, as their work. When they read aloud or speak in a language lesson, the sound is used for a few seconds and then it’s gone. What stays is the words, and how fast they read. If your school or a family turns listening off, students still do the exercises and hear themselves on their own device.",
          }),
          question: t({
            description:
              "A parent asks what happens to their child's voice when they read aloud, speak in a lesson or hand in a recording.",
            message: "Do you keep recordings of children?",
          }),
        },
        {
          answer: t({
            description: "Answers “What if a student needs help?”",
            message:
              "They can ask for an adult at school from any page, without saying why, and your school chooses who answers. We don’t promise that a computer will notice a child in danger.",
          }),
          question: t({
            description: "A parent asks what happens when a student is in trouble or in danger.",
            message: "What if a student needs help?",
          }),
        },
        {
          answer: t({
            description: "Answers “What if something goes wrong with our records?”",
            message:
              "If anyone gets to them who shouldn’t, we tell your school as soon as we know: what happened, whose records, and what we’re doing about it.",
          }),
          question: t({
            description: "A school asks what happens if somebody gets to its students' records.",
            message: "What if something goes wrong with our records?",
          }),
        },
        {
          answer: t({
            description: "Answers “Can we take our data with us?”",
            message:
              "Yes, any day, not only when you leave. After your plan ends you have at least 90 days to take it, and we write to you two weeks before we delete it.",
          }),
          question: t("Can we take our data with us?"),
        },
      ]}
    />
  );
}

export default async function SafetyPage() {
  const t = await getExtracted();

  return (
    <SitePage current="/safety" tone="mint">
      <SplitHero
        lead={t({
          description: "Under “Children learn. Adults decide.”",
          message:
            "Your school owns its data. We use it only for your classes, and give it back when you ask.",
        })}
        scene={
          <Scene height={800} phone={580}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "What AI may and may never do in the school.",
              })}
              at={[140, 60, 380, 4]}
              cut={660}
              eager
              name="ai"
              phone={[50, 20, 290, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The headline of the page on student safety: made for children, with adults in charge. <em> marks the part on its own line.",
          message: "Children learn. <em>Adults decide.</em>",
          values: { em },
        })}
        tone="mint"
      >
        {null}
      </SplitHero>
      <Promises />
      <SafetyQuestions />
    </SitePage>
  );
}
