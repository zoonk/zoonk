import "server-only";
import { logWarning } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { seal, unseal } from "../access/seal";
import {
  FIRST_VERSION,
  type GivenQuestion,
  assignmentContentSchemas,
} from "../work/assignment-content";
import { TRUE_FALSE } from "../work/question-choices";
import { showQuestion } from "../work/show-question";
import { CARD_LETTERS } from "./room-answers";

const roomSetSchema = z.strictObject({
  classSubjectId: uuidSchema(),
  content: assignmentContentSchemas.quickCheck,
  /** The test these are, whose answers go to it instead of making a check of their own. */
  testId: uuidSchema().optional(),
  title: z.string(),
});

/**
 * The questions a teacher's phone may ask a room, made whole before the class: a phone with no signal can
 * ask them, and what it sends back is what was asked, whatever changed in the bank since.
 */
export type RoomSet = z.infer<typeof roomSetSchema>;

export function sealRoomSet(set: RoomSet): string {
  return seal(JSON.stringify(roomSetSchema.parse(set)));
}

/** Null for anything we didn't seal. */
export function openRoomSet(sealed: string): RoomSet | null {
  try {
    return roomSetSchema.parse(JSON.parse(unseal(sealed)));
  } catch (error) {
    logWarning("Somebody sent questions we never sealed:", error);
    return null;
  }
}

/** A card has four sides, so a question for the room has one right answer of at most four. */
export function fitsCard(question: GivenQuestion): boolean {
  // A child who holds up a card would have to read its question and its letters.
  if (question.set || question.heard) {
    return false;
  }

  return (
    question.format === "trueFalse" ||
    (question.format === "multipleChoice" &&
      question.content.select === 1 &&
      question.content.options.length <= CARD_LETTERS.length)
  );
}

/** Whether it can be written on a chalkboard or read out: no picture or chart it leans on. */
export function fitsChalk(question: GivenQuestion): boolean {
  return !question.picture && !("visual" in question.content && question.content.visual);
}

/** The side of the card that's right, in the order the room sees the choices. */
export function getRightPlace({ choices, question }: Asked): number {
  return choices.findIndex((index) => {
    if (question.format === "trueFalse") {
      return TRUE_FALSE[index] === question.content.isTrue;
    }

    return question.format === "multipleChoice" && question.content.options[index]?.isCorrect;
  });
}

type Asked = { choices: readonly number[]; question: GivenQuestion };

function getReason({ question }: Asked): string | null {
  if (question.format === "trueFalse") {
    return question.content.reason;
  }

  return question.format === "multipleChoice"
    ? (question.content.options.find(({ isCorrect }) => isCorrect)?.reason ?? null)
    : null;
}

export function listAsked({ content: { questions, versions } }: Pick<RoomSet, "content">): Asked[] {
  return (versions[FIRST_VERSION] ?? []).flatMap(({ choices, questionId }) => {
    const question = questions.find(({ id }) => id === questionId);
    return question ? [{ choices, question }] : [];
  });
}

/** What anyone in the room may see of a question, on the board or the phone. */
export function showToRoom(asked: Asked) {
  const { context, format, image, options, question, visual } = showQuestion(asked);

  return {
    context,
    id: asked.question.id,
    image: asked.question.picture ?? image,
    isTrueFalse: format === "trueFalse",
    language: asked.question.language,
    /** Null for true or false, whose words are the app's. */
    options,
    question,
    visual,
  };
}

export type RoomQuestionView = ReturnType<typeof showToRoom>;

/** With what only the teacher's phone knows. */
export function toRoomQuestion(asked: Asked & { level: number }) {
  return {
    ...showToRoom(asked),
    level: asked.level,
    reason: getReason(asked),
    right: getRightPlace(asked),
  };
}

export type RoomQuestion = ReturnType<typeof toRoomQuestion>;
