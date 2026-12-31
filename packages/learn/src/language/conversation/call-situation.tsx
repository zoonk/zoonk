"use client";
import { type CallSource } from "@zoonk/core/language/conversations/call-page-contract";
import { Textarea } from "@zoonk/ui/components/textarea";
import { PencilIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListGroup, ListRowIconLink } from "../../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../../_components/page";
import { ChecklistRow, ChecklistRows } from "../checklist-rows";

const MAX_LENGTH = 240;

type Topic = { href: string; title: string };

export type CallTopicChoices = { lastWritten: Topic | null; lessons: Topic[] };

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
            <ListRowIconLink
              href={choices.lastWritten.href}
              icon={<PencilIcon />}
              title={choices.lastWritten.title}
            />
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
            {choices.lessons.map(({ href, title }) => (
              <ListRowIconLink href={href} icon={<PhoneIcon />} key={href} title={title} />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}

function CallTopics({ topics }: { topics: string[] }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-1">
      <PageSectionTitle>{t("What you’ll practice")}</PageSectionTitle>
      <ChecklistRows>
        {topics.map((topic) => (
          <ChecklistRow key={topic} done={false}>
            {topic}
          </ChecklistRow>
        ))}
      </ChecklistRows>
    </div>
  );
}

export function UnwrittenCall({ kind, topics }: { kind: CallSource["kind"]; topics: string[] }) {
  const t = useExtracted();

  if (kind === "practice") {
    return (
      <p className="text-muted-foreground">
        {t("A short voice call with an AI character, about this unit.")}
      </p>
    );
  }

  return (kind === "speakingMock" || kind === "examSpeaking") && topics.length > 0 ? (
    <CallTopics topics={topics} />
  ) : null;
}
