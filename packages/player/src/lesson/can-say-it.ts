"use client";

import { useCanRecord } from "@zoonk/learn/speech/use-voice-recorder";
import { CANT_LISTEN_TODAY, CANT_TALK_TODAY, useTodayChoice } from "./use-today-choice";

export function useCanSayIt(): boolean {
  const [cantTalk] = useTodayChoice(CANT_TALK_TODAY);
  const [cantListen] = useTodayChoice(CANT_LISTEN_TODAY);
  const canRecord = useCanRecord();

  return !cantListen || (canRecord && !cantTalk);
}
