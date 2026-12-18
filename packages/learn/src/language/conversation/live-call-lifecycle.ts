"use client";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { type CallLimit } from "../../_components/help-limit-notice";
import { type LiveCallSession } from "./live-call-session";
import { loadLiveCallSession } from "./load-live-call-session";
import { type ConversationConnection } from "./use-call-connection";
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
  status: Exclude<ConversationConnection["status"], "ready">,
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
  release: () => Promise<boolean>;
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

/**
 * `release` resolves true once OpenAI confirmed the session is over; only then does the browser
 * drop its peer.
 */
export function useCallRelease({
  endConnection,
  report,
  sessionRef,
  setPhase,
  stopAudio,
}: {
  endConnection: () => Promise<boolean>;
  report: CallReport;
  sessionRef: RefObject<LiveCallSession | null>;
  setPhase: (phase: LiveCallPhase) => void;
  stopAudio: () => void;
}) {
  const silence = useCallback(() => {
    stopAudio();
    sessionRef.current?.silence();
  }, [sessionRef, stopAudio]);

  const release = useCallback(async () => {
    silence();
    const closed = await endConnection();

    if (closed) {
      sessionRef.current?.dispose();
    }

    return closed;
  }, [endConnection, sessionRef, silence]);

  const endAs = useCallback(
    (reason: CallEndReason) => {
      report.send(reason);
      silence();
      setPhase("ended");
    },
    [report, setPhase, silence],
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
  phase: LiveCallPhase;
  phaseRef: RefObject<LiveCallPhase>;
  release: () => Promise<boolean>;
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

      if (current === "live" || current === "connecting") {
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
