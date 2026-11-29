"use client";

import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { type LanguageTodayView } from "@zoonk/core/view-models/language/language-view-contract";
import { DetailFacts, DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { MicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DetailAside, DetailContent, DetailLayout } from "../../_components/detail-page";
import {
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../../_components/list-group";
import { LearnPageBar } from "../../shell/learn-bar";
import { type CallStartOutcome } from "../conversation/use-call-start";
import { SpeakingPaperSection } from "./speaking-paper-section";
import { useTaskMinutes } from "./speaking-task-row";

export function SpeakingPracticeRow({
  entry,
  href,
}: {
  entry: NonNullable<LanguageTodayView["speaking"]>;
  href: string;
}) {
  const t = useExtracted();

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <MicIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{t("Exam-style speaking")}</ListRowTitle>
          <ListRowDescription>
            {t("{exam} tasks on a call", { exam: entry.title })}
          </ListRowDescription>
        </ListRowContent>
      </ListRowBody>
    </ListRowLink>
  );
}

export function SpeakingPracticeScreen({
  backHref,
  onStart,
  openTask,
  paper,
  resultHref,
}: {
  backHref: string;
  onStart: (task: string) => Promise<CallStartOutcome>;
  openTask: string | null;
  paper: SpeakingPaperView;
  resultHref: (conversationId: string) => string;
}) {
  const t = useExtracted();
  const minutes = useTaskMinutes();

  return (
    <div className="flex flex-col gap-8">
      <LearnPageBar
        back={{ href: backHref }}
        listed="learner"
        root
        title={t("Speaking practice")}
      />

      <DetailLayout>
        <DetailAside>
          <DetailHero>
            <DetailHeroText>
              <DetailTitle>{paper.title}</DetailTitle>
              <DetailFacts>
                {t("{count, plural, one {# task} other {# tasks}} · {minutes} in the exam", {
                  count: paper.tasks.length,
                  minutes: minutes(paper.minutes),
                })}
              </DetailFacts>
            </DetailHeroText>
          </DetailHero>
        </DetailAside>

        <DetailContent>
          <SpeakingPaperSection
            onStart={onStart}
            openTask={openTask}
            paper={paper}
            resultHref={resultHref}
            title={t("Tasks")}
          />
        </DetailContent>
      </DetailLayout>
    </div>
  );
}
