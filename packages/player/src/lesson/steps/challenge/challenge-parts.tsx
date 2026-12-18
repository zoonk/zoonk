"use client";

import { type ChallengeStep } from "@zoonk/core/library/challenges/challenge-graph";
import { getChallengeChoiceVerdict } from "@zoonk/core/library/challenges/challenge-run";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { BotIcon, CalendarClockIcon, CheckIcon, MinusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type StepOf } from "../lesson-step-view-props";
import { type ChallengeNames } from "./use-challenge-names";

type ChallengeContent = StepOf<"challenge">["content"];
type ChallengePanel = ChallengeContent["panels"][number];
type ChallengeMessage = ChallengeContent["nodes"][number]["messages"][number];
type ChallengeSlot = ChallengeContent["team"][number];

function ChallengeAvatar({ name, slot }: { name: string; slot: ChallengeSlot | undefined }) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
    >
      {slot?.ai ? <BotIcon className="size-4" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** "R$ 700,00", "3.4%" and "12 kg" are figures too; one never breaks between its mark and its number. */
const METRIC_NUMBER = /^(?:[^\p{N}\s]{1,3}\s?)?[+−-]?\p{N}[\p{N}.,\s]*(?:%|\s?\p{L}{1,3})?$/u;

function MetricValue({ value }: { value: string }) {
  return METRIC_NUMBER.test(value) ? value.replaceAll(" ", "\u00A0") : value;
}

/** A decision keeps its figures to one line each, so the question and every option fit above the bar. */
function ChallengeDensePanel({
  fill,
  panel,
}: {
  fill: (text: string) => string;
  panel: ChallengePanel;
}) {
  return (
    <div
      className="border-border flex w-full flex-col gap-2 rounded-xl border px-4 py-3"
      data-slot="challenge-panel"
    >
      {panel.title && (
        <p className="text-muted-foreground text-xs font-medium">{fill(panel.title)}</p>
      )}

      <dl className="flex flex-col gap-1">
        {panel.metrics.map((metric) => (
          <div className="flex items-baseline justify-between gap-4" key={metric.label}>
            <dt className="text-muted-foreground min-w-0 text-sm">{fill(metric.label)}</dt>
            <dd className="text-foreground text-end font-semibold tabular-nums">
              <MetricValue value={metric.value} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ChallengePanelView({
  dense = false,
  fill,
  panel,
}: {
  dense?: boolean;
  fill: (text: string) => string;
  panel: ChallengePanel;
}) {
  if (dense) {
    return <ChallengeDensePanel fill={fill} panel={panel} />;
  }

  return (
    <div
      className="border-border flex w-full flex-col gap-3 rounded-xl border p-4"
      data-slot="challenge-panel"
    >
      {panel.title && (
        <p className="text-muted-foreground text-xs font-medium">{fill(panel.title)}</p>
      )}

      <dl className={cn("grid gap-4", panel.metrics.length > 1 && "grid-cols-2")}>
        {panel.metrics.map((metric) => (
          <div className="flex min-w-0 flex-col gap-0.5" key={metric.label}>
            <dt className="text-muted-foreground text-xs">{fill(metric.label)}</dt>
            <dd className="flex flex-col gap-0.5">
              <span
                className={cn(
                  "text-foreground font-semibold wrap-break-word",
                  METRIC_NUMBER.test(metric.value) && "text-xl tabular-nums",
                )}
              >
                <MetricValue value={metric.value} />
              </span>
              {metric.note && (
                <span className="text-muted-foreground text-xs">{fill(metric.note)}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {panel.note && (
        <p className="text-muted-foreground text-xs leading-relaxed">
          <LessonRichText text={fill(panel.note)} />
        </p>
      )}
    </div>
  );
}

export function ChallengePanels({
  dense,
  fill,
  panels,
}: {
  dense?: boolean;
  fill: (text: string) => string;
  panels: readonly ChallengePanel[];
}) {
  return panels.map((panel, index) => {
    const key = `panel-${index}`;
    return <ChallengePanelView dense={dense} fill={fill} key={key} panel={panel} />;
  });
}

function ChallengeMessageView({
  message,
  names,
  slots,
}: {
  message: ChallengeMessage;
  names: ChallengeNames;
  slots: readonly ChallengeSlot[];
}) {
  const slot = slots.find((item) => item.id === message.from);
  const name = names.names[message.from] ?? message.from;
  const role = slot && !slot.ai && name !== slot.role ? names.fill(slot.role) : null;

  return (
    <li className="flex gap-3" data-slot="challenge-message">
      <ChallengeAvatar name={name} slot={slot} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm">
          <span className="text-foreground font-semibold">{name}</span>
          {role && (
            <span className="text-muted-foreground before:mx-1 before:content-['·']">{role}</span>
          )}
        </p>
        <p className="text-foreground text-base leading-relaxed">
          <LessonRichText text={names.fill(message.text)} />
        </p>
      </div>
    </li>
  );
}

export function ChallengeMessages({
  messages,
  names,
  slots,
}: {
  messages: readonly ChallengeMessage[];
  names: ChallengeNames;
  slots: readonly ChallengeSlot[];
}) {
  if (messages.length === 0) {
    return null;
  }

  return (
    <ul className="flex w-full flex-col gap-4">
      {messages.map((message, index) => {
        const key = `message-${index}`;
        return <ChallengeMessageView key={key} message={message} names={names} slots={slots} />;
      })}
    </ul>
  );
}

const PICK_MARKS = {
  almost: { Mark: MinusIcon, className: "text-warning-text" },
  correct: { Mark: CheckIcon, className: "text-success-text" },
  incorrect: { Mark: XIcon, className: "text-destructive-text" },
} as const;

/** The bar holds the band's anchor here, so its rise never scrolls the pick out of view. */
export function ChallengePickView({
  fill,
  pick,
}: {
  fill: (text: string) => string;
  pick: ChallengeStep;
}) {
  const t = useExtracted();
  const { className, Mark } = PICK_MARKS[getChallengeChoiceVerdict(pick.choice)];

  return (
    <LearnerBubble className="flex items-start gap-2" data-bar-anchor="" data-slot="challenge-pick">
      <Mark aria-hidden="true" className={cn("mt-1 size-4 shrink-0 stroke-3", className)} />
      <span className="min-w-0">
        <span className="sr-only">{`${t("You:")} `}</span>
        <LessonRichText text={fill(pick.choice.text)} />
      </span>
    </LearnerBubble>
  );
}

export function ChallengeTimeJump({
  fill,
  jump,
}: {
  fill: (text: string) => string;
  jump: NonNullable<ChallengeContent["nodes"][number]["choices"][number]["timeJump"]>;
}) {
  return (
    <div className="flex w-full flex-col gap-3" data-slot="challenge-time-jump">
      <p className="text-muted-foreground before:bg-border after:bg-border flex items-center gap-3 text-sm before:h-px before:flex-1 after:h-px after:flex-1">
        <CalendarClockIcon aria-hidden="true" className="size-4" />
        {fill(jump.label)}
      </p>
      {jump.panel && (
        <ChallengePanelView
          fill={fill}
          panel={
            jump.panel.title?.trim() === jump.label.trim()
              ? { ...jump.panel, title: undefined }
              : jump.panel
          }
        />
      )}
    </div>
  );
}
