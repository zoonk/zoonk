"use client";

import { PhoneOffIcon } from "lucide-react";
import {
  NoticeCard,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardTitle,
} from "../../_components/notice-card";
import { useRefusalCopy } from "../../live-call/call-refusal-copy";

export function CallsPaused() {
  const { callsPaused } = useRefusalCopy();

  return (
    <NoticeCard>
      <PhoneOffIcon aria-hidden="true" />
      <NoticeCardContent>
        <NoticeCardTitle>{callsPaused.title}</NoticeCardTitle>
        <NoticeCardDescription>{callsPaused.text}</NoticeCardDescription>
      </NoticeCardContent>
    </NoticeCard>
  );
}
