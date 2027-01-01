"use client";

import {
  askForDraftAction,
  createFramesUploadAction,
  finishRecordedDraftAction,
  getDraftAskAction,
} from "@/lib/dashboard/draft-ask-actions";
import { type DraftAsk, type DraftAskInput } from "@zoonk/core/brands/draft-asks/contract";
import { packFrames } from "@zoonk/core/brands/draft-asks/recording-frames";
import { takeFrames } from "@zoonk/editor/recording/take-frames";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useRef, useState } from "react";
import { cutRecording } from "./cut-recording";

const CHECK_MS = 1500;

export type DraftingProblem =
  | NonNullable<DraftAsk["problem"]>
  | "limitReached"
  | "limited"
  | "slow"
  | "subscriptionNeeded"
  | "tooLong"
  | "video";

export type Drafting =
  | { phase: "idle" }
  | { phase: "failed"; problem: DraftingProblem; said?: string }
  /** `share` is how much of the recording this device went through, from 0 to 1. */
  | { phase: "looking"; share: number }
  | { phase: "reading" }
  | { phase: "cutting"; total: number };

const LOST: Drafting = { phase: "failed", problem: "slow" };

type Place = Omit<Extract<DraftAskInput, { kind: "recording" }>, "frames" | "kind">;

function toRefusal(status = "failed"): DraftingProblem {
  return status === "limitReached" || status === "limited" || status === "subscriptionNeeded"
    ? status
    : "broke";
}

async function sendFrames(
  frames: Blob,
): Promise<{ pathname: string } | { problem: DraftingProblem }> {
  const answer = await createFramesUploadAction();

  if (answer.status !== "ready") {
    return { problem: toRefusal(answer.status) };
  }

  const { headers, pathname, url } = answer.upload;
  const stored = await fetch(url, { body: frames, headers, method: "PUT" });
  return stored.ok ? { pathname } : { problem: "broke" };
}

/** `opens` is where what it makes is changed: a lesson's draft, or a suggested course. */
export function useDrafting(opens: "courses" | "lessons" = "lessons") {
  const router = useRouter();
  const [state, setState] = useState<Drafting>({ phase: "idle" });
  const [askId, setAskId] = useState<string | null>(null);
  const [stills, setStills] = useState<string[]>([]);
  const recording = useRef<File | null>(null);
  const urls = useRef<string[]>([]);
  /** The press whose answer hasn't come, so the same press again is that one and is paid for once. */
  const unanswered = useRef<{ id: string; press: string } | null>(null);

  useEffect(() => {
    const { current } = urls;
    return () => current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const fail = (problem: DraftingProblem, said?: string) => {
    setAskId(null);
    setState({ phase: "failed", problem, said });
  };

  const open = (madeId: string) => router.replace(`/dashboard/${opens}/${madeId}`);

  /** `press` tells one press from another, for a recording whose pictures go to a new place each time. */
  async function ask(input: DraftAskInput, press = JSON.stringify(input)) {
    const { current } = unanswered;
    const id = current?.press === press ? current.id : crypto.randomUUID();
    unanswered.current = { id, press };
    setState({ phase: "reading" });
    const { data } = await safeAsync(() => noteAppWrite(askForDraftAction({ id, input })));

    if (data) {
      unanswered.current = null;
    }

    if (data?.status === "asked") {
      setAskId(id);
    } else {
      fail(toRefusal(data?.status));
    }
  }

  /** Takes the pictures out of the original, which only this device has. */
  async function cut({ cuts, id }: Pick<DraftAsk, "cuts" | "id">, file: File) {
    if (!cuts) {
      return;
    }

    setStills([]);
    setState({ phase: "cutting", total: cuts.length });

    const pictures = await cutRecording({
      cuts,
      file,
      onPicture: (still) => {
        const url = URL.createObjectURL(still);
        urls.current.push(url);
        setStills((current) => [...current, url]);
      },
    });

    const { data } = await safeAsync(() =>
      noteAppWrite(finishRecordedDraftAction({ id, pictures })),
    );

    if (data?.status === "ready") {
      open(id);
    } else {
      fail("video");
    }
  }

  const poll = usePoll({
    active: askId !== null,
    intervalMs: CHECK_MS,
    onPoll: async () => {
      const answer = await getDraftAskAction(askId ?? "");

      if (answer.status !== "ready" || answer.ask.state === "reading") {
        return;
      }

      const { id, problem, report, state: now } = answer.ask;
      setAskId(null);

      if (now === "ready") {
        open(id);
      } else if (now === "cutting" && recording.current) {
        void cut(answer.ask, recording.current);
      } else {
        fail(problem ?? "broke", report?.said);
      }
    },
  });

  async function sendRecording(file: File, place: Place) {
    recording.current = file;
    setState({ phase: "looking", share: 0 });

    const { data: taken } = await safeAsync(() =>
      takeFrames({ file, onProgress: (share) => setState({ phase: "looking", share }) }),
    );

    if (taken?.status !== "ready") {
      fail(taken?.status === "tooLong" ? "tooLong" : "video");
      return;
    }

    const { data: sent } = await safeAsync(() => sendFrames(packFrames(taken.recording)));

    if (sent && "pathname" in sent) {
      await ask(
        { ...place, frames: sent.pathname, kind: "recording" },
        JSON.stringify([place, file.name, file.size, file.lastModified]),
      );
    } else {
      fail(sent?.problem ?? "broke");
    }
  }

  const isLost = poll.status === "failed" || poll.status === "timedOut";

  return {
    ask: (input: DraftAskInput) => void ask(input),
    cutAgain: (found: Pick<DraftAsk, "cuts" | "id">, file: File) => void cut(found, file),
    reset: () => {
      setAskId(null);
      setState({ phase: "idle" });
    },
    sendRecording: (file: File, place: Place) => void sendRecording(file, place),
    state: isLost ? LOST : state,
    stills,
  };
}

export type DraftPlace = Place;
