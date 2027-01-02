"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type HandIn } from "@zoonk/core/schools/work/see-hand-in";
import { useSaveOnLeave } from "@zoonk/learn/writing/use-save-on-leave";
import { safeAsync } from "@zoonk/utils/error";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { usePasted } from "../writing/use-pasted";

const DRAFT_AFTER_MS = 1200;
/** As many as a save may name. */
const MOST_KNOWN = 4;

/** New words around the caret leave it before the same ones. */
function findCaret({ after, caret, kept }: { after: string; caret: number; kept: string }): number {
  return kept.endsWith(after) ? kept.length - after.length : Math.min(caret, kept.length);
}

/**
 * What's written, kept at the school a moment after they stop, so a tablet that dies loses a word at most.
 * The school keeps what they wrote on another device too, and then the box shows both.
 */
export function useDraft({
  assignmentId,
  onHandedIn,
  opened,
}: {
  assignmentId: string;
  /** Another device handed it in since. */
  onHandedIn: (now: HandIn) => void;
  /** The text the page opened with. */
  opened: string;
}) {
  const [text, setText] = useState(opened);
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(opened);
  /** What the school had when it last answered, then what was sent since with no answer. */
  const known = useRef([opened]);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const { countPastes, forgetPastes, notePaste } = usePasted(text);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const write = (next: string) => {
    latest.current = next;
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), DRAFT_AFTER_MS);
  };

  const show = (kept: string) => {
    const field = box.current;
    const caret = field?.selectionEnd ?? 0;
    const next = findCaret({ after: latest.current.slice(caret), caret, kept });
    flushSync(() => write(kept));

    if (field && document.activeElement === field) {
      field.setSelectionRange(next, next);
    }
  };

  /** Puts them in the box where their words end, under whatever the page says over it. */
  const goOn = () => {
    const field = box.current;
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
  };

  const isSaved = () => known.current.every((one) => one === latest.current);

  async function send<Answer extends { status: string }>(
    request: (sent: { over: string[]; pasted: boolean; text: string }) => Promise<Answer | null>,
  ) {
    const sent = latest.current;
    const over = known.current;
    const pastes = countPastes();
    known.current = [...over.slice(0, MOST_KNOWN - 1), sent];

    const { data: answer } = await safeAsync(() =>
      request({ over, pasted: pastes > 0, text: sent }),
    );

    if (answer?.status === "ready") {
      forgetPastes(pastes);
    } else if (answer) {
      known.current = over;
    }

    return { answer, sent };
  }

  /** Whether the page shows what the school has. */
  const keep = async (options?: { keepalive?: boolean }): Promise<boolean> => {
    const { answer, sent } = await send((draft) =>
      changeOwnWork("keepDraft", { assignmentId, ...draft }, options),
    );

    if (answer?.status === "ready") {
      const kept = answer.data.text ?? sent;

      // While they go on writing, the next save brings both.
      if (kept === sent || latest.current === sent) {
        known.current = [kept];

        if (kept !== sent) {
          show(kept);
        }
      }

      return true;
    }

    if (answer?.status === "refused" && answer.now) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `keepDraft` says what's there now with `seeHandIn`.
      const now = answer.now as HandIn;

      if (isSaved()) {
        known.current = [now.text];
        write(now.text);
      }

      onHandedIn(now);
      return true;
    }

    return false;
  };

  /** One at a time, so an older text never arrives after a newer one. */
  const inTurn = <Done>(work: () => Promise<Done>): Promise<Done> => {
    const turn = saving.current.then(work);
    saving.current = turn;
    return turn;
  };

  function save(options?: { keepalive?: boolean }): Promise<void> {
    return inTurn(async () => {
      if (!isSaved()) {
        await keep(options);
      }
    });
  }

  /** `shown` when the school had something newer, which is on the screen now for them to see first. */
  const handIn = ({ asksText }: { asksText: boolean }) =>
    inTurn(async () => {
      const { answer, sent } = await send((draft) =>
        changeOwnWork("handIn", { assignmentId, ...draft, text: asksText ? draft.text : null }),
      );

      if (answer?.status === "ready") {
        known.current = [sent];
        return { status: "handedIn" as const, text: sent, workId: answer.data.workId };
      }

      const isShown = answer?.status === "refused" && (await keep());
      return { status: isShown ? ("shown" as const) : ("failed" as const) };
    });

  useSaveOnLeave(save);

  return {
    add: (words: string) => write([latest.current.trim(), words].filter(Boolean).join("\n\n")),
    box,
    goOn,
    handIn,
    notePaste,
    save,
    text,
    write,
  };
}
