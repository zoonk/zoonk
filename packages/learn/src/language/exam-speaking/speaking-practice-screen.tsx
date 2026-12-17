"use client";

import {
  type CallSource,
  type CallTime,
  type UnitCall,
  type UnitCalls,
} from "@zoonk/core/language/conversations/call-page-contract";
import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { PencilIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useComesBackLine } from "../../_components/comes-back-words";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import {
  Page,
  PageSection,
  PageSectionHeader,
  PageSectionTitle,
  PageTitle,
} from "../../_components/page";
import { LearnPageBar } from "../../shell/learn-bar";
import { PageWithAside } from "../../shell/learn-shell";
import { CallLimitReason } from "../conversation/call-limit-message";
import { CallsPaused } from "../conversation/calls-paused";
import { useCallDuration } from "../conversation/use-call-duration";
import { SpeakingMockCard } from "../progress/speaking-mock-card";
import { SpeakingPaperSection } from "./speaking-paper-section";
import { useTaskMinutes } from "./speaking-task-row";
import { type HistoryProps, YourCalls } from "./your-calls";

type Preview = (source: CallSource) => string;

const SHOWN_UNITS = 5;

function CallAllowance({ time }: { time: CallTime }) {
  const t = useExtracted();
  const format = useCallDuration();
  const duration = format(time.seconds);

  const line =
    time.period === "day"
      ? t("{time} left today", { time: duration })
      : t("{time} left this month", { time: duration });

  const more = useComesBackLine({
    availableAt: time.resetsAt,
    period: time.period,
    status: "limitReached",
    tier: "plus",
  });

  return (
    <div className="flex flex-col gap-2">
      <BigQuantity className="text-4xl">{line}</BigQuantity>
      <Meter>
        <MeterFill className="bg-success" share={time.seconds / time.limit} />
      </Meter>
      {time.seconds > 0 && time.seconds < time.limit && more.line && !more.opened && (
        <span className="text-muted-foreground text-xs">{more.line}</span>
      )}
    </div>
  );
}

function CallRow({ unit, href, lengths }: { unit: UnitCall; href: string; lengths?: number[] }) {
  const minutes = useTaskMinutes();

  const label = lengths?.length
    ? minutes({ max: Math.max(...lengths), min: Math.min(...lengths) })
    : null;

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <PhoneIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{unit.title}</ListRowTitle>
          {unit.character && (
            <ListRowDescription>
              {[unit.character, unit.role].filter(Boolean).join(", ")}
            </ListRowDescription>
          )}
        </ListRowContent>
        {label && <ListRowTrailing className="font-sans">{label}</ListRowTrailing>}
      </ListRowBody>
    </ListRowLink>
  );
}

function SituationLink({ href, saved, title }: { href: string; saved?: boolean; title: string }) {
  const Icon = saved ? PhoneIcon : PencilIcon;

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <Icon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

function Choices({ calls, preview }: { calls: UnitCalls; preview: Preview }) {
  const t = useExtracted();
  const [shown, setShown] = useState(SHOWN_UNITS);
  const { current, earlier, personal } = calls;
  const unitHref = (chapterId: string) => preview({ chapterId, kind: "practice" });

  return (
    <>
      <PageSection>
        {!calls.call.paused && !calls.call.limit && (
          <PageSectionHeader>
            <PageSectionTitle>{t("Call now")}</PageSectionTitle>
          </PageSectionHeader>
        )}
        <ListGroup>
          {current && (
            <CallRow
              unit={current}
              href={unitHref(current.chapterId)}
              lengths={calls.call.minutes}
            />
          )}
          <SituationLink href={preview({ kind: "personal" })} title={t("Choose a situation")} />
          {personal && (
            <SituationLink
              saved
              href={preview({ kind: "personal", scenarioId: personal.scenarioId })}
              title={personal.title}
            />
          )}
        </ListGroup>
      </PageSection>
      {earlier.length > 0 && (
        <PageSection>
          <PageSectionHeader>
            <PageSectionTitle>{t("Earlier units")}</PageSectionTitle>
          </PageSectionHeader>
          <ListGroup>
            {earlier.slice(0, shown).map((unit) => (
              <CallRow key={unit.chapterId} unit={unit} href={unitHref(unit.chapterId)} />
            ))}
          </ListGroup>
          {earlier.length > shown && (
            <Button
              className="self-start"
              variant="outline"
              size="sm"
              onClick={() => setShown(shown + SHOWN_UNITS)}
            >
              {t("Show more")}
            </Button>
          )}
        </PageSection>
      )}
    </>
  );
}

export function SpeakingPracticeScreen({
  backHref,
  calls,
  history,
  more,
  openTask,
  paper,
  preview,
  resultHref,
}: HistoryProps & {
  backHref: string;
  calls: UnitCalls;
  openTask: string | null;
  paper: SpeakingPaperView | null;
  preview: Preview;
}) {
  const t = useExtracted();
  const { call, time, mock } = calls;
  const choices = <Choices calls={calls} preview={preview} />;

  return (
    <PageWithAside
      asideLabel={t("Your calls")}
      aside={
        history.items.length > 0 ? (
          <YourCalls
            history={history}
            key={history.items[0]?.conversationId}
            more={more}
            resultHref={resultHref}
          />
        ) : null
      }
    >
      <article className="flex min-w-0 flex-col">
        <LearnPageBar back={{ href: backHref }} listed="learner" root title={t("Speaking")} />
        <Page>
          <PageTitle>{t("Speaking")}</PageTitle>
          {!call.paused && time && <CallAllowance time={time} />}
          {!call.paused && call.limit && <CallLimitReason limit={call.limit} />}
          {paper ? (
            <SpeakingPaperSection
              title={t("Speaking exam")}
              key={openTask}
              openTask={openTask}
              paper={paper}
              taskHref={(task) => preview({ kind: "examSpeaking", task })}
              resultHref={resultHref}
              pausedAtHub={call.paused}
            >
              {choices}
            </SpeakingPaperSection>
          ) : (
            <>
              {call.paused && <CallsPaused />}
              {choices}
            </>
          )}
          {mock && (
            <SpeakingMockCard
              exam={mock}
              href={preview({ kind: "speakingMock" })}
              paused={call.paused}
              showPause={false}
            />
          )}
        </Page>
      </article>
    </PageWithAside>
  );
}
