import { MarketingQuestions } from "@/components/marketing/marketing-questions";
import {
  type MarketingQuestion,
  getAiLessonsQuestion,
  getFreeQuestion,
  getListeningQuestion,
  getMockScoreQuestion,
} from "@/components/marketing/pages/shared-questions";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { getExtracted } from "next-intl/server";
import { type CourseKind } from "./course-kind";

async function getQuestions({ kind }: { kind: CourseKind }): Promise<MarketingQuestion[]> {
  const [t, aiLessons, free] = await Promise.all([
    getExtracted("marketing"),
    getAiLessonsQuestion(),
    getFreeQuestion(),
  ]);

  const beginning: MarketingQuestion = {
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

  const length: MarketingQuestion = {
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
      await getListeningQuestion(),
      length,
    ];
  }

  return [beginning, length, aiLessons];
}

/** Three questions a visitor asks about this kind of course, the first open, as a FAQ for search. */
export async function CourseQuestions({ kind }: { kind: CourseKind }) {
  const questions = await getQuestions({ kind });

  return (
    <>
      <JsonLd items={[faqJsonLd(questions)]} />
      <MarketingQuestions questions={questions} />
    </>
  );
}
