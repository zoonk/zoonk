import "server-only";
import { db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type ReadingScript } from "@zoonk/utils/reading-script";
import { type LearnerText } from "../../language/reading-script/_utils/in-reader-script";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import {
  getReaderScript,
  loadReadingScripts,
} from "../../language/reading-script/_utils/reader-script";
import { type TutorSubject } from "./tutor-subject";

export type TutorReader = { language: string; script: ReadingScript | null };

/** The learner's own questions, and what they answered on the screen they asked about. */
const tutorLearnerText: LearnerText = (key) => key === "question" || key === "selectedAnswer";

/** The language a thread's subject teaches: its lesson's or unit's, or its goal's. */
function getSubjectLanguage(subject: TutorSubject): string | null {
  if (subject.kind === "lesson") {
    return subject.lesson.targetLanguage;
  }

  if (subject.kind === "chapter") {
    return subject.targetLanguage;
  }

  if (subject.kind === "call") {
    return subject.call.targetLanguage;
  }

  return subject.kind === "plan" || subject.kind === "subject"
    ? getGoalContentLanguage(subject.goal)
    : null;
}

/**
 * A tutor read as its learner reads the subject's language. A shared answer was written in the
 * stored script for whoever asked first; the learner's own questions keep their letters.
 */
export function inTutorReaderScript<T>(
  value: T,
  { subject, userId }: { subject: TutorSubject; userId: string },
): Promise<T> {
  return inLearnerScript(value, {
    language: getSubjectLanguage(subject),
    learnerText: tutorLearnerText,
    userId,
  });
}

/** The language the lesson a question is about teaches, from its screen's snapshot. */
function getScreenLanguage(snapshot: unknown): string | null {
  const screen =
    isJsonObject(snapshot) && isJsonObject(snapshot.screen) ? snapshot.screen : snapshot;

  const course = isJsonObject(screen) ? screen.course : null;
  const language = isJsonObject(course) ? course.targetLanguage : null;

  return typeof language === "string" ? language : null;
}

async function findGoalLanguage({ goalId, userId }: { goalId: string | null; userId: string }) {
  const goal = goalId
    ? await db.query.goals.findFirst({
        columns: { kind: true, targetLanguage: true },
        where: { id: goalId, userId },
      })
    : null;

  return getGoalContentLanguage(goal ?? null);
}

/**
 * The language a question is about, the lesson's or else the thread's goal's, and the script its
 * learner reads it in; null when it's about none.
 */
export async function loadTutorReader({
  contextSnapshot,
  goalId,
  userId,
}: {
  contextSnapshot: unknown;
  goalId: string | null;
  userId: string;
}): Promise<TutorReader | null> {
  const [language, scripts] = await Promise.all([
    getScreenLanguage(contextSnapshot) ?? findGoalLanguage({ goalId, userId }),
    loadReadingScripts(userId),
  ]);

  return language ? { language, script: getReaderScript({ language, scripts }) } : null;
}
