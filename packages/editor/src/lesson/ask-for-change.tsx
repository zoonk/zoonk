"use client";

import { MAX_LINE_REQUEST } from "@zoonk/core/brands/courses/line-limits";
import { type LineAsk, type suggestLine as suggest } from "@zoonk/core/brands/courses/suggest-line";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@zoonk/ui/components/input-group";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useLessonActions } from "./lesson-actions";

/** What a rewrite reads besides the line: its lesson, what the line is and what's around it. */
export type LinePlace = Pick<LineAsk, "lessonId" | "role" | "screen">;

type Answer = Awaited<ReturnType<typeof suggest>>;

function useProblemWords() {
  const t = useExtracted();

  return (status?: Answer["status"]): string => {
    if (status === "unfit") {
      return t("That isn’t about this line. Say how it should read.");
    }

    return status === "limitReached"
      ? t("Your monthly limit is full. You can still type the change yourself.")
      : t("That didn’t work. Try again.");
  };
}

/** Says in a few words how the line should change. What comes back is only a draft. */
export function AskForChange({
  line,
  onAsk,
  place,
}: {
  line: string;
  /**
   * Called when they ask. What it returns puts the answer in the line, or answers false when the
   * line was written again meanwhile, so what they typed stays.
   */
  onAsk: () => (text: string) => boolean;
  place: LinePlace;
}) {
  const t = useExtracted();
  const { suggestLine } = useLessonActions();
  const toWords = useProblemWords();
  const [request, setRequest] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, startTransition] = useTransition();

  function ask() {
    const rewrite = onAsk();
    setProblem(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => suggestLine({ ...place, line, request }));

      if (data?.status === "ready") {
        if (rewrite(data.text)) {
          setRequest("");
        }
      } else {
        setProblem(toWords(data?.status));
      }
    });
  }

  return (
    <form
      className="flex min-w-0 flex-1 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();

        if (request.trim() && line.trim() && !asking) {
          ask();
        }
      }}
    >
      <InputGroup>
        <InputGroupInput
          aria-label={t("Say what to change")}
          autoComplete="off"
          maxLength={MAX_LINE_REQUEST}
          onChange={(event) => setRequest(event.target.value)}
          placeholder={t("Say what to change…")}
          value={request}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            aria-label={t("Rewrite this line")}
            busy={asking}
            disabled={!request.trim()}
            icon={<SendIcon aria-hidden="true" />}
            size="icon-sm"
            type="submit"
            variant="default"
          />
        </InputGroupAddon>
      </InputGroup>
      {problem && (
        <p className="text-destructive-text text-sm" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}
