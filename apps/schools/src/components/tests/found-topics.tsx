"use client";

import { type FoundTopic } from "@zoonk/core/schools/tests/question-bank";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Button } from "@zoonk/ui/components/button";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ItemCode } from "../library/item-code";
import { ListCredits } from "../library/official-text";

function TopicBody({ topic }: { topic: FoundTopic }) {
  const t = useExtracted();

  return (
    <ListRowBody>
      <ListRowContent>
        <ListRowTitle className="line-clamp-2">
          <ItemLine text={topic.title} />
        </ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">
        {topic.questions > 0
          ? t({
              description: "[assessment-count] How many questions a test has.",
              id: "testQuestions",
              message: "{count, plural, one {# question} other {# questions}}",
              values: { count: topic.questions },
            })
          : t("No questions yet")}
      </ListRowTrailing>
    </ListRowBody>
  );
}

/** The official codes a teacher typed, each with how many questions it has. */
export function FoundTopics({
  onPick,
  topics,
}: {
  onPick: (topic: FoundTopic) => void;
  topics: readonly FoundTopic[];
}) {
  const t = useExtracted();

  if (topics.length === 0) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {t("Nothing found. Try other words.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ListGroup>
        {topics.map((topic) => (
          <ListRowButton key={topic.id} onClick={() => onPick(topic)}>
            <TopicBody topic={topic} />
          </ListRowButton>
        ))}
      </ListGroup>
      <ListCredits items={topics} />
    </div>
  );
}

/** The one whose questions are listed, and the way back to the test's own. */
export function PickedTopic({ onClose, topic }: { onClose: () => void; topic: FoundTopic }) {
  const t = useExtracted();
  const { code, title } = topic;

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        {code && <ItemCode>{code}</ItemCode>}
        <p className="font-medium wrap-anywhere">
          <ItemLine text={title} />
        </p>
      </div>
      <Button
        aria-label={t({
          description: "[button] Goes back to the first questions.",
          message: "Clear",
        })}
        onClick={onClose}
        size="icon"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
