import {
  getAiLessonsQuestion,
  getFreeQuestion,
  getMockScoreQuestion,
} from "@/components/marketing/pages/shared-questions";
import { JsonLd } from "@/components/public/json-ld";
import {
  DISCLOSURE_ANSWER_CLASS,
  DISCLOSURE_LINK_CLASS,
  PublicDisclosure,
} from "@/components/public/public-disclosure";
import { PublicQuestions } from "@/components/public/public-questions";
import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { faqJsonLd } from "@/lib/public/structured-data";
import { cn } from "@zoonk/ui/lib/utils";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type CourseKind } from "./course-kind";

type Question = { answer: string; id: string; pricing?: boolean; question: string };

async function getQuestions({ kind }: { kind: CourseKind }): Promise<Question[]> {
  const [t, aiLessons, free] = await Promise.all([
    getExtracted("marketing"),
    getAiLessonsQuestion(),
    getFreeQuestion(),
  ]);

  const beginning: Question = {
    answer: t(
      "No. A few quick questions find what you already know, and your plan starts after it.",
    ),
    id: "beginning",
    question: t("Do I have to start from the beginning?"),
  };

  if (kind === "new") {
    return [
      {
        answer: t(
          "This course’s lessons are written when you build your plan, so they start from what you already know. You see your first lessons right after a few quick questions.",
        ),
        id: "no-lessons",
        question: t("Why is there no list of lessons yet?"),
      },
      aiLessons,
      free,
    ];
  }

  const length: Question = {
    answer: t(
      "Your plan skips what you already know, so it depends on where you start. Each lesson takes a few minutes.",
    ),
    id: "length",
    question: t("How long does the course take?"),
  };

  if (kind === "exam") {
    return [await getMockScoreQuestion(), length, aiLessons];
  }

  if (kind === "language") {
    return [
      {
        answer: t(
          "At your level. A short test finds what you already know, and your plan skips the lessons below it.",
        ),
        id: "level",
        question: t("I already know some of the language. Where do I start?"),
      },
      {
        answer: t("Talk out loud with a character before you have the conversation for real."),
        id: "speaking",
        question: t("Can I practice speaking first?"),
      },
      length,
    ];
  }

  if (kind === "instrument") {
    return [
      { ...beginning, answer: t("No. Say how much you already know, and your plan starts there.") },
      {
        answer: t(
          "It listens on your device while you play and shows what it heard. Nothing is recorded.",
        ),
        id: "listening",
        question: t("How does it know what I’m playing?"),
      },
      length,
    ];
  }

  return [beginning, length, aiLessons];
}

/** Three questions a visitor asks about this kind of course, the first open, as a FAQ for search. */
export async function CourseQuestions({ kind }: { kind: CourseKind }) {
  const [t, questions, locale] = await Promise.all([
    getExtracted(),
    getQuestions({ kind }),
    getAppLocale(),
  ]);

  const space = getSentenceSpace(locale);

  return (
    <>
      <JsonLd items={[faqJsonLd(questions)]} />

      <PublicQuestions id="questions-title">
        {questions.map((item, index) => (
          <PublicDisclosure key={item.id} open={index === 0} summary={item.question}>
            <p className={cn(DISCLOSURE_ANSWER_CLASS, "pr-9")}>
              {item.answer}
              {item.pricing && (
                <>
                  {space}
                  <Link className={DISCLOSURE_LINK_CLASS} href="/pricing">
                    {t("See prices")}
                  </Link>
                </>
              )}
            </p>
          </PublicDisclosure>
        ))}
      </PublicQuestions>
    </>
  );
}
