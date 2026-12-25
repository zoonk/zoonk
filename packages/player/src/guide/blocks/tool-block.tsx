import {
  type ActivityAnswer,
  activityAnswerSchema,
} from "@zoonk/core/library/activities/activity-answer-schema";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import {
  type ActivityStepContent,
  exploresSolved,
} from "@zoonk/core/library/activities/activity-templates";
import { isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { useMemo } from "react";
import { z } from "zod";
import { controlAnswer, controlPositions } from "../../activities/_utils/practice-controls";
import { PracticeWorkContext } from "../../activities/_utils/use-practice-state";
import { WrongPartContext } from "../../activities/_utils/wrong-part";
import { BrowserCanvas, CanvasBoundary } from "../../activities/browser-canvas";
import { PlayerInteractionContext } from "../../player-context";
import { type BlockOf, type Tappable } from "./guide-block";

/** Written by core for this turn, with parts left out that a whole activity has to have. */
const drawnContentSchema = z.custom<ActivityStepContent>((value) => isJsonObject(value));

const NOTHING_ASKED = { check: { kind: "choice", options: [], question: "" }, prompt: "" };
const SOLVED = { check: { explanation: "", kind: "interaction" }, prompt: "" };

function drawnContent(content: ActivityStepContent, { explores, fields }: BlockOf<"tool">) {
  const drawn = { ...content, ...(fields && { fields }) };

  return {
    content: drawnContentSchema.parse({ ...drawn, ...(explores && NOTHING_ASKED) }),
    expected:
      explores && exploresSolved(content.template)
        ? getActivityExpected(drawnContentSchema.parse({ ...drawn, ...SOLVED }))
        : null,
  };
}

const partsSchema = z.array(z.union([z.number(), z.string()]));

function readParts(value: string | undefined): string[] {
  const parts = partsSchema.safeParse(parseJsonOrNull(value ?? "null"));
  return parts.success ? parts.data.map(String) : [];
}

function changedPart(before: readonly string[], after: readonly string[]): string | null {
  return (
    after.find((part) => !before.includes(part)) ??
    before.find((part) => !after.includes(part)) ??
    null
  );
}

/** One of the tool's own controls, where the turn asks the learner to move it. */
export type ToolControl = { name: string; onMove: (value: number) => void; value: number | null };

function withControl(answer: ActivityAnswer | null, control: ToolControl | null) {
  if (!control || control.value === null) {
    return answer;
  }

  return answer?.kind === "numeric"
    ? { ...answer, value: control.value }
    : controlAnswer({ ...controlPositions(answer), [control.name]: control.value });
}

function movedTo(answer: ActivityAnswer | null, { name }: ToolControl): number | undefined {
  return answer?.kind === "numeric" ? answer.value : controlPositions(answer)[name];
}

/** The learner's own work with the whole tool, kept in the practice's draft. */
export type FreeWork = {
  edit: (key: string, value: string) => void;
  work?: Record<string, string>;
};

/** Where the draft keeps the tool's answer, beside the work its canvas saves itself. */
const FREE_ANSWER_KEY = "freeAnswer";

function readAnswer(saved: string | undefined): ActivityAnswer | null {
  return activityAnswerSchema.safeParse(parseJsonOrNull(saved ?? "null")).data ?? null;
}

/**
 * The template's own canvas, drawn as this turn has it. It holds still unless the turn is about
 * pressing a part of it, moving one control or using all of it.
 */
export function ToolBlock({
  block,
  content,
  control,
  free,
  labelId,
  taps,
}: {
  block: BlockOf<"tool">;
  content: ActivityStepContent;
  control: ToolControl | null;
  free: FreeWork | null;
  labelId: string;
  taps: Tappable;
}) {
  const { answer, explores, fields, work } = block;
  const shown = useMemo(() => drawnContent(content, block), [block, content]);
  const savedAnswer = free?.work?.[FREE_ANSWER_KEY];
  const freeAnswer = useMemo(() => readAnswer(savedAnswer), [savedAnswer]);
  // Listening to a melody again answers nothing, so its player is always live.
  const isPlayer = content.template === "notationPlayer";
  const isStill = !free && !control && !taps.isLive && !isPlayer;

  const draft = free ?? {
    edit: (key: string, value: string) => {
      const part = changedPart(readParts(work[key]), readParts(value));

      if (taps.isLive && part !== null) {
        taps.onTap(part);
      }
    },
    work,
  };

  function handleAnswer(next: ActivityAnswer | null) {
    if (free) {
      free.edit(FREE_ANSWER_KEY, JSON.stringify(next));
    }

    if (control) {
      const value = movedTo(next, control);

      if (value !== undefined) {
        control.onMove(value);
      }
    }

    if (taps.isLive && next?.kind === "selection") {
      const part = changedPart(taps.found, next.ids);

      if (part !== null) {
        taps.onTap(part);
      }
    }
  }

  function shownAnswer(): ActivityAnswer | null {
    if (free) {
      return freeAnswer ?? answer;
    }

    return taps.found.length > 0
      ? { ids: [...taps.found], kind: "selection" }
      : withControl(answer, control);
  }

  return (
    // A canvas reads its place when it's mounted, so each new one is a new canvas.
    <PracticeWorkContext
      key={JSON.stringify([answer, explores, fields, work, taps.presses, free !== null])}
      value={draft}
    >
      <PlayerInteractionContext value={isStill ? "paused" : "active"}>
        <WrongPartContext value={taps.wrong}>
          <div className="w-full" inert={isStill}>
            <CanvasBoundary>
              <BrowserCanvas
                answer={shownAnswer()}
                content={shown.content}
                expected={shown.expected}
                labelId={labelId}
                onAnswerChange={handleAnswer}
                phase={explores ? "explore" : "answering"}
                preview={!free && !control}
              />
            </CanvasBoundary>
          </div>
        </WrongPartContext>
      </PlayerInteractionContext>
    </PracticeWorkContext>
  );
}
