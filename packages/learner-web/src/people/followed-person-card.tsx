"use client";

import { type FollowedPerson } from "@zoonk/core/people/following/contract";
import { useExtracted } from "next-intl";
import { NewMark } from "../brands/brand-newness";
import { sendFromBrowser } from "../lib/api/browser-api";
import { PersonCard } from "./person-card";
import { useSkillLevel, useSkillName } from "./use-skill-words";

/** What's newest on their page, in the place of what they do. */
function useNews({ news }: FollowedPerson): string | null {
  const t = useExtracted();
  const getLevel = useSkillLevel();
  const getName = useSkillName();

  if (news?.kind !== "test") {
    return news?.title ?? null;
  }

  return [
    t({
      description:
        "The newest thing about somebody the person follows: a test they passed. {skill} is what it was on.",
      message: "Passed the {skill} test",
      values: { skill: getName({ name: news.title, targetLanguage: news.targetLanguage }) },
    }),
    getLevel(news),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Sent as the page opens, so it outlives this one and never holds up the tap. */
function sendSeen(username: string) {
  void sendFromBrowser({
    keepalive: true,
    method: "POST",
    path: `/v1/people/${username}/news-views`,
  });
}

export function FollowedPersonCard({ person }: { person: FollowedPerson }) {
  const news = useNews(person);
  const { isNew, line, now, username } = person;

  return (
    <PersonCard
      end={isNew && <NewMark />}
      line={news ?? now?.title ?? line}
      onClick={isNew ? () => sendSeen(username) : undefined}
      person={person}
    />
  );
}
