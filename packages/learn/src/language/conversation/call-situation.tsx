"use client";
import { type CallSource } from "@zoonk/core/language/conversations/call-page-contract";
import { type SpeakingMockExam } from "@zoonk/core/language/conversations/conversation-contract";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { ListGroup, ListRowContent, ListRowLink, ListRowTitle } from "../../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../../_components/page";
import { useSpeakingMockDescription } from "../progress/speaking-mock-card";

const MAX_LENGTH = 240;

type Topic = { href: string; title: string };

export type CallTopicChoices = { lastWritten: Topic | null; lessons: Topic[] };

function TopicRow({ href, title }: Topic) {
  return (
    <ListRowLink href={href}>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

export function Situation({
  choices,
  value,
  onChange,
}: {
  choices: CallTopicChoices | null;
  value: string;
  onChange: (text: string) => void;
}) {
  const t = useExtracted();

  return (
    <>
      <div className="flex flex-col gap-3">
        <Textarea
          aria-label={t("What do you want to talk about?")}
          className="min-h-24"
          maxLength={MAX_LENGTH}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t({
            description:
              "Placeholder in the field where a learner types what they want to talk about in a voice call: two everyday examples.",
            message: "Order breakfast, buy a train ticket…",
          })}
          value={value}
        />
        {choices?.lastWritten && (
          <ListGroup>
            <TopicRow {...choices.lastWritten} />
          </ListGroup>
        )}
      </div>
      {choices && choices.lessons.length > 0 && (
        <PageSection>
          <PageSectionHeader>
            <PageSectionTitle>
              {t({
                description:
                  "Title over a list of situations the learner already studied, each a voice call they can start.",
                message: "From your lessons",
              })}
            </PageSectionTitle>
          </PageSectionHeader>
          <ListGroup>
            {choices.lessons.map((topic) => (
              <TopicRow key={topic.href} {...topic} />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}

export function AboutCall({
  kind,
  mock,
}: {
  kind: CallSource["kind"];
  mock?: SpeakingMockExam | null;
}) {
  const t = useExtracted();
  const mockDescription = useSpeakingMockDescription();

  if (mock) {
    return <p className="text-muted-foreground">{mockDescription(mock)}</p>;
  }

  return kind === "practice" ? (
    <p className="text-muted-foreground">
      {t("A short voice call with an AI character, about this unit.")}
    </p>
  ) : null;
}
