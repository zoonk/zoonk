import { type WorkAnswer } from "@zoonk/db";
import { readAssignmentContent } from "../work/assignment-content";
import { listQuestionTexts } from "../work/given-rows";
import { toJson } from "../work/to-json";
import { readRoomRules } from "./room-rules";
import { getRightPlace, listAsked } from "./room-set";

type Room = { content: unknown; rules: unknown };

/** How many hands went up in the question most answered, for a check nobody's name is on. */
export function countHands({ rules }: Pick<Room, "rules">): number {
  const { hands } = readRoomRules(rules);

  return Math.max(
    0,
    ...Object.values(hands).map((counts) => counts.reduce((sum, count) => sum + count, 0)),
  );
}

/** What a room answered to each question, in the order it was asked: how many got it, of how many. */
export function tallyRoom({
  answers,
  room,
}: {
  answers: readonly Pick<WorkAnswer, "questionKey" | "verdict">[];
  room: Room;
}): { id: string; of: number; right: number; text: string }[] {
  const content = readAssignmentContent({ content: room.content, kind: "quickCheck" });
  const { hands } = readRoomRules(room.rules);
  const texts = listQuestionTexts({ content: toJson({ questions: content.questions }) });

  return listAsked({ content }).map((asked) => {
    const { id } = asked.question;
    const own = answers.filter(({ questionKey }) => questionKey === id);
    const counts = hands[id];
    const text = texts.get(id) ?? "";

    return counts
      ? {
          id,
          of: counts.reduce((sum, count) => sum + count, 0),
          right: counts[getRightPlace(asked)] ?? 0,
          text,
        }
      : {
          id,
          of: own.length,
          right: own.filter(({ verdict }) => verdict === "right").length,
          text,
        };
  });
}
