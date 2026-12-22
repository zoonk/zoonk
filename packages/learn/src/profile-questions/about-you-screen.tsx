"use client";

import { type MemoryView } from "@zoonk/core/memory/memory-contract";
import { type ProfileQuestionsView } from "@zoonk/core/profile/questions/profile-question-contract";
import { isBiographyQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type SayingView } from "@zoonk/core/profile/sayings/saying-contract";
import { QUANTITY_UNIT_CLASS } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { ListGroup } from "../_components/list-group";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
} from "../_components/notice-card";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { SwitchSettingRow } from "../_components/setting-rows";
import { findRowMenu } from "../_utils/use-keep-focus";
import { MemoryFactRow } from "../memory/memory-fact-row";
import { type MemoryActions, useMemoryNotes } from "../memory/use-memory-notes";
import { GroupTitle } from "./about-you-names";
import { ABOUT_YOU_GROUPS, countAboutYouAnswers, findAboutYouNotes } from "./about-you-order";
import { QuestionLabel, QuestionRow } from "./about-you-question-row";
import { AddSayingRow, type SayingActions, SayingRow, useSayings } from "./learner-sayings";

function MemoryOffNotice({ onTurnOn }: { onTurnOn: () => void }) {
  const t = useExtracted();

  return (
    <NoticeCard>
      <NoticeCardContent>
        <NoticeCardDescription>{t("“Your day” and “For fun” need Memory.")}</NoticeCardDescription>
        <NoticeCardActions>
          <Button onClick={onTurnOn} size="sm" variant="outline">
            {t("Turn on Memory")}
          </Button>
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}

function MemorySwitch({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      <SwitchSettingRow
        checked={enabled}
        description={t(
          "Makes lessons and plans fit your life. When off, your notes stay here, unused.",
        )}
        label={t("Remember things about you")}
        onCheckedChange={onChange}
      />
    </ListGroup>
  );
}

function readoutUnit(chunks: React.ReactNode) {
  return <span className={QUANTITY_UNIT_CLASS}>{chunks}</span>;
}

/** How many questions have an answer, as a number over one cell per question. */
function AnsweredTally({ sayings, view }: { sayings: SayingView[]; view: ProfileQuestionsView }) {
  const t = useExtracted();
  const { answered, total } = countAboutYouAnswers({ sayings, view });

  return (
    <div className="flex flex-col gap-3" data-slot="about-you-tally">
      <p className="text-readout font-sans">
        {t.rich({
          description:
            "About you's readout: how many of its questions the learner answered, such as “4 of 10 answered”; the words after the number show smaller.",
          message: "{answered, number} <rest>of {total, number} answered</rest>",
          values: { answered, rest: readoutUnit, total },
        })}
      </p>
      <MeterParts aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <MeterPart className={index < answered ? "bg-foreground/60" : undefined} key={index} />
        ))}
      </MeterParts>
    </div>
  );
}

function Topic({
  children,
  id,
}: {
  children: React.ReactNode;
  id: React.ComponentProps<typeof GroupTitle>["group"];
}) {
  const titleId = `about-you-${id}`;

  return (
    <PageSection aria-labelledby={titleId}>
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>
          <GroupTitle group={id} />
        </PageSectionTitle>
      </PageSectionHeader>

      <ListGroup>{children}</ListGroup>
    </PageSection>
  );
}

function findScreen() {
  return document.querySelector<HTMLElement>("[data-slot=about-you-screen]");
}

/** The row that adds a sentence, the page's first control that opens a sheet. */
function findAddSaying() {
  return findScreen()?.querySelector<HTMLElement>("[aria-haspopup=dialog]");
}

/**
 * What the learner told us and what Zoonk remembers, by topic: a question's row holds its answer,
 * and the sentences and notes no question asked for sit under the topic they belong to.
 */
export function AboutYouScreen({
  actions,
  current = null,
  memory: savedMemory,
  sayings: savedSayings,
  view,
}: {
  actions: MemoryActions & SayingActions;
  /** The question open beside the list. */
  current?: string | null;
  memory: MemoryView;
  sayings: SayingView[];
  view: ProfileQuestionsView;
}) {
  const memory = useMemoryNotes({ actions, memory: savedMemory, whenEmpty: findAddSaying });
  const mine = useSayings({ actions, sayings: savedSayings, whenEmpty: findAddSaying });
  const notes = findAboutYouNotes({ facts: memory.facts, view });

  const groups = ABOUT_YOU_GROUPS.map((group) => ({
    ...group,
    facts: notes.filter((fact) => group.notes.includes(fact.category)),
    sayings: group.id === "learn" ? mine.sayings : [],
  })).filter((group) => group.questions.length > 0 || group.facts.length > 0);

  const texts = groups.flatMap((group) => [...group.sayings, ...group.facts]);

  /** The "…" that takes the removed row's place. */
  const focusAfter = (id: string) => {
    const index = texts.findIndex((text) => text.id === id);
    return () => findRowMenu(findScreen(), index);
  };

  // The notice and its button go as memory turns on, so focus moves to the switch that stays.
  const turnOnMemory = () => {
    memory.setEnabled(true);
    findScreen()?.querySelector<HTMLElement>("[role=switch]")?.focus({ preventScroll: true });
  };

  return (
    <div className="flex flex-col gap-7" data-slot="about-you-screen">
      <AnsweredTally sayings={mine.sayings} view={view} />

      {groups.map((group) => {
        const asked = group.questions.map((id) => {
          const question = view.questions.find((item) => item.id === id);

          return (
            question && (
              <QuestionRow
                current={current === id}
                editable={memory.enabled || !isBiographyQuestion(id)}
                key={id}
                question={question}
              />
            )
          );
        });

        const written = group.sayings.length + group.facts.length > 0 && (
          <ul>
            {group.sayings.map((saying) => (
              <SayingRow
                key={saying.id}
                onDelete={() => mine.removeSaying(saying.id, focusAfter(saying.id))}
                onEdit={(text) => mine.editSaying(saying.id, text)}
                saying={saying}
              />
            ))}
            {group.facts.map((fact) => (
              <MemoryFactRow
                fact={fact}
                key={fact.id}
                memoryEnabled={memory.enabled}
                onDelete={() => memory.removeFact(fact.id, focusAfter(fact.id))}
                onEdit={(statement) => memory.updateFact(fact.id, statement)}
              />
            ))}
          </ul>
        );

        return (
          <Fragment key={group.id}>
            {group.id === "day" && !memory.enabled && <MemoryOffNotice onTurnOn={turnOnMemory} />}

            {group.id === "learn" ? (
              <Topic id={group.id}>
                <AddSayingRow count={mine.sayings.length} onAdd={mine.addSaying}>
                  <QuestionLabel muted={mine.sayings.length === 0} question="learningSupport" />
                </AddSayingRow>
                {written}
                {asked}
              </Topic>
            ) : (
              <Topic id={group.id}>
                {asked}
                {written}
              </Topic>
            )}
          </Fragment>
        );
      })}

      <MemorySwitch enabled={memory.enabled} onChange={memory.setEnabled} />
    </div>
  );
}
