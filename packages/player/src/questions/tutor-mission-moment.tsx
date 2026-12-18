"use client";

import { type CreatedLessonQuestion } from "@zoonk/core/lesson-questions/contract";
import { MissionMoment, OnboardingMissionMoment } from "@zoonk/learn/missions/mission-moment";
import { useCallback, useEffect, useRef, useState } from "react";

/** What a question to the buddy finished: one of the day's missions, or whole onboarding missions. */
export type ChatMissions = Pick<CreatedLessonQuestion, "missionMoment" | "onboardingMissions">;

function hasMissions(missions: ChatMissions) {
  return Boolean(missions.missionMoment || missions.onboardingMissions?.finished.length);
}

/** A moment belongs to the conversation whose question earned it, and shows only there. */
export function useConversationMissionMoment({
  conversationId,
  onMoment,
}: {
  conversationId: string;
  onMoment?: (missions: ChatMissions) => void;
}) {
  const [latest, setLatest] = useState<{
    conversationId: string;
    missions: ChatMissions;
  } | null>(null);

  const onMomentRef = useRef(onMoment);

  useEffect(() => {
    onMomentRef.current = onMoment;
  }, [onMoment]);

  const receive = useCallback(
    (next: ChatMissions) => {
      const earned = hasMissions(next);
      setLatest(earned ? { conversationId, missions: next } : null);

      if (earned) {
        onMomentRef.current?.(next);
      }
    },
    [conversationId],
  );

  return {
    moment: latest?.conversationId === conversationId ? latest.missions : null,
    receive,
  };
}

/** Said in the chat's own lines, so the buddy's answer is never covered. */
export function ConversationMissionMoment({ moment }: { moment: ChatMissions | null }) {
  if (!moment) {
    return null;
  }

  return (
    <>
      {moment.missionMoment && (
        <MissionMoment
          completed={moment.missionMoment.completed}
          missions={moment.missionMoment.missions}
        />
      )}
      <OnboardingMissionMoment finished={moment.onboardingMissions?.finished ?? []} />
    </>
  );
}
