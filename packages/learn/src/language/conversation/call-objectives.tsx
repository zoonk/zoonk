"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { PageSectionTitle } from "../../_components/page";
import { SheetHeader } from "../../_components/sheet-header";
import { TASK_COLUMN_CLASS } from "../../_components/task-layout";
import { useCountOf } from "../../_utils/count-of";
import { ChecklistRow, ChecklistRows } from "../checklist-rows";
import { SpeakingCard } from "../exam-speaking/speaking-card";

export function countMetGoals(conversation: LanguageConversationView, met: string[]): number {
  return conversation.objectives.filter((objective) => met.includes(objective.label)).length;
}

export function CallObjectives({
  conversation,
  met,
  titled = true,
}: {
  conversation: LanguageConversationView;
  met: string[];
  titled?: boolean;
}) {
  const t = useExtracted();
  const countOf = useCountOf();
  const titleId = useId();
  const { objectives } = conversation;

  if (conversation.examTask) {
    return (
      <SpeakingCard
        card={conversation.examTask.card}
        compact
        language={conversation.targetLanguage}
      />
    );
  }

  const done = countMetGoals(conversation, met);

  return (
    <section
      aria-label={titled ? undefined : t("Call goals")}
      aria-labelledby={titled ? titleId : undefined}
      className="flex flex-col gap-1"
    >
      {titled && (
        <div className="flex items-center justify-between gap-3">
          <PageSectionTitle id={titleId}>{t("Call goals")}</PageSectionTitle>
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {countOf(done, objectives.length)}
          </span>
        </div>
      )}
      <ChecklistRows>
        {objectives.map((objective) => (
          <ChecklistRow
            className="py-2"
            description={objective.description}
            done={met.includes(objective.label)}
            key={objective.label}
            lang={conversation.targetLanguage}
          >
            {objective.label}
          </ChecklistRow>
        ))}
      </ChecklistRows>
    </section>
  );
}

export function CallGoalsSheet({
  conversation,
  goalsTitle,
  goalsMet,
  met,
}: {
  conversation: LanguageConversationView;
  goalsTitle: string;
  goalsMet: string;
  met: string[];
}) {
  const [goalsOpen, setGoalsOpen] = useState(false);

  return (
    <>
      <div className={TASK_COLUMN_CLASS}>
        <ListRowButton aria-haspopup="dialog" onClick={() => setGoalsOpen(true)}>
          <ListRowLeading>
            <ListRowIcon>
              <TargetIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{goalsTitle}</ListRowTitle>
          </ListRowContent>
          {!conversation.examTask && <ListRowTrailing>{goalsMet}</ListRowTrailing>}
        </ListRowButton>
      </div>

      <Drawer onOpenChange={setGoalsOpen} open={goalsOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{goalsTitle}</DrawerTitle>
          </SheetHeader>
          <DrawerContent>
            <CallObjectives conversation={conversation} met={met} titled={false} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
