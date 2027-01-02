"use client";

import {
  type CallPage,
  type CallPreparation,
  type CallSource,
} from "@zoonk/core/language/conversations/call-page-contract";
import { useRef, useState } from "react";
import { type CallLimit, received, useLiveLimit } from "../../_components/help-limit-notice";
import { useCallLeave } from "../../live-call/use-call-leave";
import {
  type CallAudio,
  type TappedCallAudio,
  holdCallAudio,
} from "../../live-call/use-call-microphone";
import { type CallTopicChoices } from "./call-situation";

type Refusal =
  | { status: "failed" | "callsPaused" | "plusRequired" }
  | { status: "limit"; limit: CallLimit };

type Outcome =
  | Refusal
  | { status: "ready" | "changed" | "cancelled" }
  | { status: "writing"; generationId: string };

export type CallPreviewPage = Pick<CallPage, "intro" | "title"> &
  Partial<Omit<CallPage, "activity" | "intro" | "title" | "topics">>;

export type CallPreviewProps = {
  choices?: CallTopicChoices | null;
  page: CallPreviewPage;
  source: CallSource;
  exitHref: string;
  onStart: (input: { audio: TappedCallAudio; minutes: number }) => Promise<Outcome>;
  prepare: (body: CallPreparation) => Promise<Outcome>;
  reread: (scenarioId?: string) => void;
  rereading: boolean;
  resultHref: (conversationId: string) => string;
};

export function useCallPreview({
  onStart,
  page,
  prepare,
  reread,
  rereading,
  source,
}: Omit<CallPreviewProps, "choices" | "exitHref" | "resultHref">) {
  const { call, intro } = page;
  const [minutes, setMinutes] = useState(call?.defaultMinutes ?? intro?.minutes ?? 0);
  const [draft, setDraft] = useState("");
  const saved = useRef<CallPreparation | null>(null);
  const [state, setState] = useState<Outcome | { status: "idle" | "starting" }>({ status: "idle" });
  const generation = useRef(0);

  useCallLeave(() => {
    generation.current += 1;

    setState((current) =>
      current.status === "starting" || current.status === "writing" ? { status: "idle" } : current,
    );
  });

  const choose = source.kind === "personal" && !source.scenarioId;
  const isPractice = source.kind === "practice" || source.kind === "personal";

  const preparing = async () => {
    const mine = generation.current;

    if (!saved.current) {
      saved.current = choose
        ? { ...source, scenarioId: crypto.randomUUID(), situation: draft.trim() }
        : source;
    }

    const request = saved.current;
    setState({ status: "starting" });
    const result = await prepare(request).catch(() => ({ status: "failed" }) as const);

    if (generation.current !== mine) {
      return;
    }

    if (result.status === "ready") {
      reread(request.scenarioId);
      setState({ status: "idle" });
      return;
    }

    setState(result.status === "limit" ? { ...result, limit: received(result.limit) } : result);
  };

  const start = async (opened: CallAudio) => {
    const audio = holdCallAudio(opened);
    const mine = generation.current;
    setState({ status: "starting" });
    const result = await onStart({ audio, minutes }).catch(() => ({ status: "failed" }) as const);

    if (result.status !== "ready") {
      audio.release();
    }

    if (generation.current !== mine) {
      return;
    }

    if (result.status === "changed") {
      reread();
    }

    setState(result.status === "limit" ? { ...result, limit: received(result.limit) } : result);
  };

  const limit = useLiveLimit(state.status === "limit" ? state.limit : (call?.limit ?? null));
  const paused = call?.paused || state.status === "callsPaused";
  const busy = state.status === "starting" || rereading;

  const plus =
    !paused &&
    !limit &&
    Boolean(
      page.plusRequired ||
      state.status === "plusRequired" ||
      (isPractice && call?.plusMinutes.includes(minutes)),
    );

  function changeDraft(text: string) {
    if (!busy) {
      setDraft(text);
      saved.current = null;
    }
  }

  function changeMinutes(next: number) {
    if (!busy) {
      setMinutes(next);
      setState({ status: "idle" });
    }
  }

  return {
    busy,
    changeDraft,
    changeMinutes,
    choose,
    draft,
    isPractice,
    limit,
    minutes,
    onReady: () => reread(saved.current?.scenarioId),
    paused,
    plus,
    preparing,
    start,
    state,
  };
}
