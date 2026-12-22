"use client";

import { type MemoryFactView } from "@zoonk/core/memory/memory-contract";
import { useExtracted } from "next-intl";
import { useFormatMomentDate } from "../_utils/iso-date";

function useFactSourceName(fact: MemoryFactView): string {
  const t = useExtracted();

  if (fact.origin === "noticed") {
    return t("Noticed from your activity");
  }

  const kind = fact.source?.kind;

  switch (kind) {
    case undefined:
    case "profile":
    case "onboarding":
      return t("You told us");
    case "chat":
      return t("From a chat");
    case "call":
      return t({
        description:
          "Where a remembered fact came from: a live practice call. Use the word the app uses for these calls, and keep it apart from “From a chat”, a typed chat with the tutor.",
        message: "From a call",
      });
    default:
      return kind satisfies never;
  }
}

export function MemoryFactSource({ fact }: { fact: MemoryFactView }) {
  const formatDay = useFormatMomentDate();
  const source = useFactSourceName(fact);

  return (
    <>
      {source}
      {" · "}
      <time className="tabular-nums" dateTime={new Date(fact.createdAt).toISOString()}>
        {formatDay(fact.createdAt)}
      </time>
    </>
  );
}
