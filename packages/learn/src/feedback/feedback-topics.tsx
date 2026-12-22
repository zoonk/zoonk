"use client";

import { type FeedbackTopic } from "@zoonk/core/feedback/contract";
import { FEEDBACK_TOPICS } from "@zoonk/core/feedback/feedback-fields";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { BugIcon, LightbulbIcon, MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const TOPIC_ICONS: Record<FeedbackTopic, React.ReactNode> = {
  idea: <LightbulbIcon aria-hidden="true" />,
  problem: <BugIcon aria-hidden="true" />,
  question: <MessageCircleIcon aria-hidden="true" />,
};

export function readFeedbackTopic(value: FormDataEntryValue | null): FeedbackTopic | undefined {
  return FEEDBACK_TOPICS.find((topic) => topic === value);
}

function useTopicWords() {
  const t = useExtracted("feedback");

  return {
    labels: {
      idea: t({
        description: "A kind of message on the Help page: an idea for Zoonk.",
        message: "Idea",
      }),
      problem: t({
        description:
          "[feedback-topic] A kind of message on the Help page: something in Zoonk that went wrong.",
        message: "Problem",
      }),
      question: t({
        description: "[feedback-topic] A kind of message on the Help page: a question about Zoonk.",
        message: "Question",
      }),
    } satisfies Record<FeedbackTopic, string>,
    placeholders: {
      idea: t("What would make Zoonk better for you?"),
      problem: t("What went wrong, and what were you doing?"),
      question: t("How can we help you?"),
    } satisfies Record<FeedbackTopic, string>,
  };
}

export function useTopicPlaceholder(topic: FeedbackTopic): string {
  return useTopicWords().placeholders[topic];
}

/**
 * What the message is: a question, a problem or an idea. Radios in the form, so the pick goes with
 * the message, and a pick made before the page hydrates stays picked.
 */
export function FeedbackTopics({
  onChange,
  value,
}: {
  onChange: (topic: FeedbackTopic) => void;
  value: FeedbackTopic;
}) {
  const t = useExtracted("feedback");
  const { labels } = useTopicWords();

  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="sr-only">
        {t({
          description: "Names the Question, Problem and Idea choices on the Help page.",
          message: "What’s your message about?",
        })}
      </legend>

      {FEEDBACK_TOPICS.map((topic) => (
        <label
          className={cn(
            "border-input hover:bg-muted has-focus-visible:ring-ring/50 min-h-control relative flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors has-focus-visible:ring-[3px] [&_svg]:size-4",
            "has-checked:bg-foreground has-checked:forced-fill has-checked:hover:bg-foreground has-checked:text-background has-checked:border-transparent",
          )}
          key={topic}
        >
          <RadioInput
            checked={value === topic}
            className="absolute -inset-px m-0 cursor-pointer appearance-none rounded-lg opacity-0"
            name="topic"
            onChange={() => onChange(topic)}
            value={topic}
          />
          {TOPIC_ICONS[topic]}
          {labels[topic]}
        </label>
      ))}
    </fieldset>
  );
}
