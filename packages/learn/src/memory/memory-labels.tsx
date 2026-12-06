"use client";

import { type MemoryFactView } from "@zoonk/core/memory/memory-contract";
import { useExtracted } from "next-intl";
import { useFormatMomentDate } from "../_utils/iso-date";

export type MemoryCategory = MemoryFactView["category"];

/** The extractor gives the same English one id, so without a namespace a category would share another screen's translation, like the mastery state “Learning”. */
export function MemoryCategoryName({ category }: { category: MemoryCategory }) {
  const t = useExtracted("memoryCategories");

  switch (category) {
    case "goals":
      return t("Goals");
    case "background":
      return t({
        description:
          "A category of what Zoonk remembers about the learner: their studies, job, school year and the languages they speak.",
        message: "Background",
      });
    case "routine":
      return t("Routine");
    case "preferences":
      return t({
        description: "[memory-category] The category for remembered learner likes and preferences.",
        message: "Preferences",
      });
    case "learning":
      return t({
        description:
          "[memory-category] A category of what Zoonk remembers about the learner: how their studies are going, like mixing up two ideas or reading better than they speak.",
        message: "Learning",
      });
    case "context":
      return t("Context");
    default:
      return t("Context");
  }
}

function useFactSourceName(fact: MemoryFactView): string {
  const t = useExtracted();

  if (fact.origin === "noticed") {
    return t("Noticed from your activity");
  }

  switch (fact.source?.kind) {
    case undefined:
    case "profile":
    case "onboarding":
      return t("You told us");
    case "chat":
      return t("From a chat");
    case "session":
      return t("From your lessons");
    case "call":
      return t({
        description:
          "Where a remembered fact came from: a live practice call. Use the word the app uses for these calls, and keep it apart from “From a chat”, a typed chat with the tutor.",
        message: "From a call",
      });
    default:
      return t("From your lessons");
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
