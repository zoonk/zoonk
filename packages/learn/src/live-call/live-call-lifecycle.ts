"use client";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { type CallLimit } from "../_components/help-limit-notice";
import { type LiveCallSession } from "./live-call-session";
import { loadLiveCallSession } from "./load-live-call-session";
import { type CallConnection } from "./use-call-connection";
import { type LiveCallPhase } from "./use-call-controls";
import { type CallAudio, openCallAudio } from "./use-call-microphone";
import { type CallEndReason, type CallReport } from "./use-call-report";

export type LiveCallError =
  | "callInProgress"
  | "callsPaused"
  | "connect"
  | "dropped"
  | "ended"
  | "limit"
  | "plusRequired";

/** What a locked phone or another tab does to a call: ends it, or drops it so they can call back. */
export type CallHiding = "drops" | "ends";

/**
 * The microphone opens before the call is reserved, since the server's deadline starts then and a
 * permission prompt would take its time. Null when the start was cancelled meanwhile, the problem
 * when the microphone can't be used: only the learner chooses a typed call.
 */
export async function openCall({
  audio,
  isCurrent,
  keepAudio,
}: {
  audio: CallAudio | null | undefined;
  isCurrent: () => boolean;
  keepAudio: (audio: CallAudio) => boolean;
}) {
  // A null handoff was released on leave before the call mounted. Only a fresh tap can ask again.
  if (document.hidden || audio === null) {
    audio?.stop();
    return { audio, live: null };
  }

  const live = loadLiveCallSession();
  const opened = audio ?? (await openCallAudio());

  if (typeof opened === "string") {
    return isCurrent() ? opened : null;
  }

  if (!isCurrent()) {
    opened.stop();
    return null;
  }

  if (!keepAudio(opened)) {
    return null;
  }

  const loaded = await live;
  return isCurrent() ? { audio: opened, live: loaded } : null;
}

export function toConnectionError(
  status: Exclude<CallConnection["status"], "ready">,
): LiveCallError {
  if (status === "failed" || status === "previousConnectionClosing") {
    return "connect";
  }

  return status;
}

export function useCallProblem({
  phase,
  release,
  setPhase,
}: {
  phase: LiveCallPhase;
  release: () => Promise<void>;
  setPhase: (phase: LiveCallPhase) => void;
}) {
  const [problem, setProblem] = useState<{ error: LiveCallError; limit: CallLimit | null } | null>(
    null,
  );

  const fail = useCallback(
    (error: LiveCallError, limit: CallLimit | null = null) => {
      void release();
      setProblem({ error, limit });
      setPhase("failed");
    },
    [release, setPhase],
  );

  const shown = phase === "failed" ? problem : null;

  return { error: shown?.error ?? null, fail, limit: shown?.limit ?? null };
}

/** `release` hangs up: closing the connection is what lets the server settle the call. */
export function useCallRelease({
  endConnection,
  report,
  sessionRef,
  setPhase,
  stopAudio,
}: {
  endConnection: () => Promise<void>;
  report: CallReport;
  sessionRef: RefObject<LiveCallSession | null>;
  setPhase: (phase: LiveCallPhase) => void;
  stopAudio: () => void;
}) {
  const release = useCallback(async () => {
    stopAudio();
    sessionRef.current?.close();
    await endConnection();
  }, [endConnection, sessionRef, stopAudio]);

  const endAs = useCallback(
    (reason: CallEndReason) => {
      report.send(reason);
      stopAudio();
      sessionRef.current?.close();
      setPhase("ended");
    },
    [report, sessionRef, setPhase, stopAudio],
  );

  return { endAs, release };
}

function useCallWakeLock(live: boolean) {
  useEffect(() => {
    if (!live || !navigator.wakeLock) {
      return;
    }

    const lock = navigator.wakeLock.request("screen").catch(() => null);

    return () => {
      void lock.then((held) => held?.release()).catch(() => null);
    };
  }, [live]);
}

export function useCallLifecycle({
  cancelStart,
  continuing,
  endFromOutside,
  endOnHide,
  fail,
  hiding = "ends",
  phase,
  phaseRef,
  release,
  report,
}: {
  cancelStart: () => void;
  continuing: boolean;
  endFromOutside: (reason: CallEndReason) => void;
  endOnHide: () => void;
  fail: (error: LiveCallError) => void;
  hiding?: CallHiding;
  phase: LiveCallPhase;
  phaseRef: RefObject<LiveCallPhase>;
  release: () => Promise<void>;
  report: CallReport;
}) {
  useCallWakeLock(phase === "live");

  const end = (backToIntro: () => void) => {
    cancelStart();

    if (phaseRef.current === "connecting" && !continuing) {
      report.send("learnerEnded");
      backToIntro();
      return;
    }

    endFromOutside("learnerEnded");
  };

  const leave = (background: boolean, backToIntro: () => void) => {
    const current = phaseRef.current;

    if (background) {
      endOnHide();

      if (hiding === "ends" && (current === "live" || current === "connecting")) {
        end(backToIntro);
        return;
      }
    }

    cancelStart();

    if (current === "connecting" || current === "live") {
      fail(current === "live" ? "dropped" : "connect");
    } else {
      void release();
    }
  };

  return { end, leave };
}

export function useCallSession() {
  const [session, setSession] = useState<LiveCallSession | null>(null);
  const sessionRef = useRef<LiveCallSession | null>(null);

  const keepSession = useCallback((created: LiveCallSession) => {
    sessionRef.current = created;
    setSession(created);
  }, []);

  return { keepSession, session, sessionRef };
}
