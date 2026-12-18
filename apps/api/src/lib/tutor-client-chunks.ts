import { mayStartWithKind, readAnswerKind } from "@zoonk/ai/tasks/tutor/answer-kind";
import {
  LESSON_QUESTION_PLAN_CHANGE_PART,
  LESSON_QUESTION_REPLACED_CHANGES_PART,
  LESSON_QUESTION_TOOL_OFFER_PART,
} from "@zoonk/core/lesson-questions/contract";
import {
  LESSON_QUESTION_FIGURE_PART,
  LESSON_QUESTION_TEACHING_CHANGE_PART,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type TutorAnswerRun } from "@zoonk/core/lesson-questions/tutor-answer";
import { createReadingScriptReplacer } from "@zoonk/utils/reading-script";
import { createEmDashReplacer } from "@zoonk/utils/string";
import { type UIMessageChunk } from "ai";

const STEP_BREAK = "\n\n";
const PROPOSE_CHANGE_TOOL = "proposeChange";
const DRAW_TOOL = "draw";
const OFFER_APP_TOOL = "offerAppTool";

type SentParts = { figures: number; offers: number; proposals: number; teaching: number };

function toPlanParts({ run, sent }: { run: TutorAnswerRun; sent: SentParts }): UIMessageChunk[] {
  const proposal = run.proposals[sent.proposals];

  if (!proposal) {
    return [];
  }

  sent.proposals += 1;

  const replaced: UIMessageChunk = {
    data: { ids: proposal.replaced },
    type: LESSON_QUESTION_REPLACED_CHANGES_PART,
  };

  return [
    { data: proposal.change, type: LESSON_QUESTION_PLAN_CHANGE_PART },
    ...(proposal.replaced.length > 0 ? [replaced] : []),
  ];
}

function toFigureParts({ run, sent }: { run: TutorAnswerRun; sent: SentParts }): UIMessageChunk[] {
  const figure = run.figures[sent.figures];
  sent.figures += figure ? 1 : 0;
  return figure ? [{ data: figure, type: LESSON_QUESTION_FIGURE_PART }] : [];
}

function toTeachingParts({
  run,
  sent,
}: {
  run: TutorAnswerRun;
  sent: SentParts;
}): UIMessageChunk[] {
  const change = run.teachingChanges[sent.teaching];
  sent.teaching += change ? 1 : 0;
  return change ? [{ data: change, type: LESSON_QUESTION_TEACHING_CHANGE_PART }] : [];
}

function toToolParts({
  run,
  sent,
  toolName,
}: {
  run: TutorAnswerRun;
  sent: SentParts;
  toolName: string | undefined;
}): UIMessageChunk[] {
  if (toolName === PROPOSE_CHANGE_TOOL) {
    return [
      ...toPlanParts({ run, sent }),
      ...toTeachingParts({ run, sent }),
      ...toFigureParts({ run, sent }),
    ];
  }

  if (toolName === DRAW_TOOL) {
    return toFigureParts({ run, sent });
  }

  if (toolName === OFFER_APP_TOOL) {
    const offer = run.offers[sent.offers];
    sent.offers += offer ? 1 : 0;
    return offer ? [{ data: offer, type: LESSON_QUESTION_TOOL_OFFER_PART }] : [];
  }

  return [];
}

type TextReplacer = { end: () => string; push: (piece: string) => string };

/** Holds a text's first words until they can't be the `KIND:` line the saved answer leaves out. */
function createKindStripper(): TextReplacer {
  const state = { done: false, held: "" };

  const release = (): string => {
    state.done = true;
    const { text } = readAnswerKind(state.held);
    state.held = "";
    return text;
  };

  return {
    end: () => (state.done ? "" : release()),
    push: (piece) => {
      if (state.done) {
        return piece;
      }

      state.held += piece;
      return state.held.includes("\n") || !mayStartWithKind(state.held) ? release() : "";
    },
  };
}

/**
 * The `KIND:` line goes, em dashes become what the saved answer writes, then the text takes the
 * reader's script.
 */
function createTextReplacer(run: TutorAnswerRun): TextReplacer {
  const kind = createKindStripper();
  const dashes = createEmDashReplacer();
  const script = run.reader ? createReadingScriptReplacer(run.reader) : null;
  const clean = (piece: string) => dashes.push(kind.push(piece));
  const finish = () => dashes.push(kind.end()) + dashes.end();

  if (!script) {
    return { end: finish, push: clean };
  }

  return {
    end: () => script.push(finish()) + script.end(),
    push: (piece) => script.push(clean(piece)),
  };
}

/**
 * Tool calls stay on the server: only what a card shows reaches the client (a proposed plan or
 * teaching change, a drawing, an offered app tool), as one data part each.
 */
export function toClientChunks(run: TutorAnswerRun) {
  const text = { pendingBreak: false, written: false };
  const toolNames = new Map<string, string>();
  const replacers = new Map<string, TextReplacer>();
  const sent: SentParts = { figures: 0, offers: 0, proposals: 0, teaching: 0 };

  return new TransformStream<UIMessageChunk, UIMessageChunk>({
    transform(chunk, controller) {
      if (chunk.type === "tool-input-available") {
        toolNames.set(chunk.toolCallId, chunk.toolName);
        return;
      }

      if (chunk.type === "tool-output-available") {
        toToolParts({ run, sent, toolName: toolNames.get(chunk.toolCallId) }).forEach((part) =>
          controller.enqueue(part),
        );

        return;
      }

      if (chunk.type.startsWith("tool-")) {
        return;
      }

      if (chunk.type === "text-start") {
        text.pendingBreak = text.written;
        replacers.set(chunk.id, createTextReplacer(run));
      }

      const write = (id: string, delta: string) => {
        if (!delta) {
          return;
        }

        if (text.pendingBreak) {
          controller.enqueue({ delta: STEP_BREAK, id, type: "text-delta" });
          text.pendingBreak = false;
        }

        text.written = true;
        controller.enqueue({ delta, id, type: "text-delta" });
      };

      if (chunk.type === "text-delta" && chunk.delta) {
        write(chunk.id, replacers.get(chunk.id)?.push(chunk.delta) ?? chunk.delta);
        return;
      }

      if (chunk.type === "text-end") {
        write(chunk.id, replacers.get(chunk.id)?.end() ?? "");
        replacers.delete(chunk.id);
      }

      controller.enqueue(chunk);
    },
  });
}
