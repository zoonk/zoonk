"use client";

import { type ChallengeTopic } from "@zoonk/core/checkpoints/challenge-contract";
import { isTricksterDuel } from "@zoonk/core/sessions/brain-power";
import { useExtracted, useFormatter } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "../_components/list-group";
import { PageSectionTitle } from "../_components/page";
import { useChallengeScreen } from "./challenge-context";

type TopicRow = { subject: string | null; topics: string[] };

function getTopicRows(topics: readonly ChallengeTopic[]): TopicRow[] {
  const bySubject = Map.groupBy(topics, (topic) => topic.subject);

  return [...bySubject].flatMap(([subject, group]): TopicRow[] => {
    const names = [...new Set(group.map((topic) => topic.name))];

    return subject === null
      ? names.map((name) => ({ subject, topics: [name] }))
      : [{ subject, topics: names }];
  });
}

export function useTopicsTitle(): string | null {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();

  if (challenge.mock || challenge.topics.length === 0) {
    return null;
  }

  if (!isTricksterDuel(challenge)) {
    return t("This week's topics");
  }

  return challenge.status === "done"
    ? t({
        description:
          "Opens a finished Trickster duel's topics. Don't give the Trickster a gender where your language can avoid it.",
        message: "What it asked",
      })
    : t({
        description:
          "Opens a Trickster duel's topics. Don't give the Trickster a gender where your language can avoid it.",
        message: "What it'll ask",
      });
}

export function TopicRows() {
  const format = useFormatter();
  const { challenge } = useChallengeScreen();

  return (
    <ListGroup>
      {getTopicRows(challenge.topics).map((row) => (
        <ListRow key={`${row.subject ?? ""}:${row.topics.join(",")}`}>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{row.subject ?? row.topics[0]}</ListRowTitle>
              {row.subject !== null && (
                <ListRowDescription className="line-clamp-2">
                  {format.list(row.topics, { style: "short", type: "unit" })}
                </ListRowDescription>
              )}
            </ListRowContent>
          </ListRowBody>
        </ListRow>
      ))}
    </ListGroup>
  );
}

export function ChallengeTopics() {
  const title = useTopicsTitle();

  if (!title) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2">
      <PageSectionTitle className="with-aside:sr-only">{title}</PageSectionTitle>
      <TopicRows />
    </section>
  );
}
