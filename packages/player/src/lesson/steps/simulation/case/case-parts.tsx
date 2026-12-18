"use client";

import {
  type ChapterCase,
  type ChapterCaseMove,
  type ChapterCasePanel,
  type ChapterCaseTeamSlot,
} from "@zoonk/core/library/steps/contract/chapter-case-content";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { BotIcon, CalendarClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type CaseNames } from "./use-case-names";

type CaseMessage = ChapterCase["beats"][number]["messages"][number];

export function CaseLabel({
  as: Tag = "p",
  children,
  className,
  id,
}: {
  as?: "h3" | "p";
  children: string;
  className?: string;
  id?: string;
}) {
  return (
    <Tag className={cn("text-muted-foreground text-xs font-medium", className)} id={id}>
      {children}
    </Tag>
  );
}

export function CaseAvatar({
  name,
  slot,
}: {
  name: string;
  slot: ChapterCaseTeamSlot | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
    >
      {slot?.ai ? <BotIcon className="size-4" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

const METRIC_NUMBER = /^[+−-]?\p{N}[\p{N}.,\s]*%?$/u;

export function CasePanelView({
  fill,
  panel,
}: {
  fill: (text: string) => string;
  panel: ChapterCasePanel;
}) {
  return (
    <div
      className="border-border flex w-full flex-col gap-3 rounded-xl border p-4"
      data-slot="challenge-panel"
    >
      {panel.title && <CaseLabel>{fill(panel.title)}</CaseLabel>}

      <dl className={cn("grid gap-4", panel.metrics.length > 1 && "grid-cols-2")}>
        {panel.metrics.map((metric) => (
          <div className="flex min-w-0 flex-col gap-0.5" key={metric.label}>
            <dt className="text-muted-foreground text-xs">{fill(metric.label)}</dt>
            <dd className="flex flex-col gap-0.5">
              <span
                className={cn(
                  "text-foreground font-semibold",
                  METRIC_NUMBER.test(metric.value) && "text-2xl tabular-nums",
                )}
              >
                {metric.value}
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

export function CaseMessageView({
  message,
  names,
  slots,
}: {
  message: CaseMessage;
  names: CaseNames;
  slots: readonly ChapterCaseTeamSlot[];
}) {
  const slot = slots.find((item) => item.id === message.from);
  const name = names.names[message.from] ?? message.from;
  const role = slot && !slot.ai && name !== slot.role ? names.fill(slot.role) : null;

  return (
    <li className="flex gap-3" data-slot="challenge-message">
      <CaseAvatar name={name} slot={slot} />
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

export function CasePickView({ text }: { text: string }) {
  const t = useExtracted();

  return (
    <li className="flex justify-end" data-slot="challenge-pick">
      <LearnerBubble>
        <span className="sr-only">{`${t("You:")} `}</span>
        <LessonRichText text={text} />
      </LearnerBubble>
    </li>
  );
}

export function CaseTimeJump({
  fill,
  jump,
}: {
  fill: (text: string) => string;
  jump: NonNullable<ChapterCaseMove["timeJump"]>;
}) {
  return (
    <li className="flex flex-col gap-3" data-slot="challenge-time-jump">
      <p className="text-muted-foreground before:bg-border after:bg-border flex items-center gap-3 text-sm before:h-px before:flex-1 after:h-px after:flex-1">
        <CalendarClockIcon aria-hidden="true" className="size-4" />
        {fill(jump.label)}
      </p>
      {jump.panel && <CasePanelView fill={fill} panel={jump.panel} />}
    </li>
  );
}
