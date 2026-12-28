"use client";

import { type PlanChanges } from "@zoonk/core/schools/teaching/compare-plans";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { BoardText } from "@zoonk/print/board-text";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import {
  LinkIcon,
  ListChecksIcon,
  type LucideIcon,
  MessagesSquareIcon,
  PencilLineIcon,
  PresentationIcon,
  ScissorsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { InLanguage } from "../app/in-language";
import { ActivityWords } from "./activity-words";

type Content = NonNullable<PlanPage["content"]>;
type Step = Content["plan"]["steps"][number];

const ICONS: Record<Step["kind"], LucideIcon> = {
  activity: ScissorsIcon,
  check: ListChecksIcon,
  discuss: MessagesSquareIcon,
  practice: PencilLineIcon,
  start: PresentationIcon,
};

/** A step's room on screen: enough for its words, and then as tall as it is long. */
const BASE_PX = 44;
const PX_A_MINUTE = 4.6;

/** What this room has that changes how a step goes. */
export function findRoomChange({
  index,
  plan,
  room,
}: {
  index: number;
  plan: Content["plan"];
  room: readonly string[];
}): string | null {
  const own = [
    ...(room.includes("tablets") ? plan.rooms.tablets : []),
    ...(room.includes("projector") ? plan.rooms.projector : []),
  ];

  return (
    own
      .filter(({ step }) => step === index + 1)
      .map(({ change }) => change)
      .join(" ") || null
  );
}

function Minutes({ before, now }: { before: number | null; now: number }) {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground flex shrink-0 gap-1.5 font-mono text-xs leading-5 tabular-nums">
      {before !== null && (
        <s>
          <span className="sr-only">
            {t({ description: "How long it was before a change.", message: "Before:" })}
          </span>
          {before}
        </s>
      )}
      <span className={cn(before !== null && "text-foreground font-semibold")}>
        {t("{minutes, number} min", { minutes: now })}
      </span>
    </span>
  );
}

/** What a step says, all of it in the language it's written in. */
function WrittenStep({
  activity,
  change,
  step: { board, kind, say, watch },
  students,
}: {
  activity: Content["plan"]["activity"];
  change: string | null;
  step: Step;
  students: number;
}) {
  const t = useExtracted();

  return (
    <>
      {say && (
        <p className="text-base leading-6 font-medium text-pretty">
          <q>{say}</q>
        </p>
      )}
      {board && (
        <div className="bg-background ring-border/70 flex flex-col gap-1 rounded-lg p-3 text-sm ring-1 ring-inset">
          <span className="text-muted-foreground text-xs">
            {t({ description: "The classroom's chalkboard.", message: "On the board" })}
          </span>
          <BoardText text={board} />
        </div>
      )}
      {change && <p className="text-sm leading-6">{change}</p>}
      <p className="text-sm leading-6">
        <b className="font-medium">
          {t({
            description: "What a teacher sees that says students got it.",
            message: "Look for",
          })}
        </b>{" "}
        {watch}
      </p>
      {kind === "activity" && <ActivityWords activity={activity} students={students} />}
    </>
  );
}

function StepWords({
  language,
  links,
  ownLinks,
  ...written
}: React.ComponentProps<typeof WrittenStep> & {
  language: string;
  links: React.ReactNode;
  ownLinks: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 pt-3" lang={language}>
      <InLanguage language={language}>
        <WrittenStep {...written} />
      </InLanguage>
      {links}
      {ownLinks && <div lang="">{ownLinks}</div>}
    </div>
  );
}

function StepCard({
  change,
  content,
  hasOwnLinks,
  index,
  language,
  links,
  moved,
  ownLinks,
  step,
  students,
}: {
  change: string | null;
  content: Content;
  hasOwnLinks: boolean;
  index: number;
  language: string;
  links: React.ReactNode;
  moved: PlanChanges["steps"][number];
  ownLinks: React.ReactNode;
  step: Step;
  students: number;
}) {
  const t = useExtracted();
  const Icon = ICONS[step.kind];
  const hasMoved = moved !== null;

  return (
    <li
      className={cn(
        "bg-muted/60 flex flex-col rounded-xl",
        hasMoved && "ring-success/70 ring-2 ring-inset",
      )}
      data-moved={hasMoved || undefined}
    >
      <Collapsible className="flex flex-1 flex-col">
        <CollapsibleTrigger
          style={{ minHeight: BASE_PX + step.minutes * PX_A_MINUTE }}
          className="focus-visible:ring-ring/50 grid flex-1 grid-cols-[auto_1fr_auto_auto] content-start items-start gap-x-4 gap-y-0.5 rounded-xl p-4 text-start outline-none focus-visible:ring-[3px]"
        >
          <Icon aria-hidden="true" className="text-muted-foreground mt-0.5 size-4" />
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm font-medium">
            <span lang={language}>{step.title}</span>
            {hasOwnLinks && (
              <LinkIcon
                aria-label={t("Has a link")}
                className="text-muted-foreground size-3.5"
                role="img"
              />
            )}
            {moved?.isNew && (
              <span className="text-success text-xs">
                {t({ description: "A step that wasn't in the class before.", message: "New" })}
              </span>
            )}
            {moved?.words && <span className="sr-only">{t("Changed")}</span>}
          </span>
          <Minutes before={moved?.minutes ?? null} now={step.minutes} />
          <FoldChevron className="mt-0.5 self-start" />
          <span
            className="text-muted-foreground col-start-2 -col-end-1 text-sm leading-6 text-pretty"
            lang={language}
          >
            {step.do}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="px-4 pb-4 sm:ps-12">
          <StepWords
            activity={content.plan.activity}
            change={change}
            key={index}
            language={language}
            links={links}
            ownLinks={ownLinks}
            step={step}
            students={students}
          />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** A class drawn to scale: a longer step takes more room. What to say and write is one tap away. */
export function StepList({
  changes,
  content,
  language,
  links,
  ownLinks,
  room,
  students,
}: {
  /** What the last change moved. */
  changes: PlanChanges | null;
  content: Content;
  language: string;
  /** What opens from a step, by its kind. */
  links: Partial<Record<Step["kind"], React.ReactNode>>;
  /** What the teacher put beside each step. */
  ownLinks: readonly React.ReactNode[];
  room: readonly string[];
  /** How many the class is given to. */
  students: number;
}) {
  const t = useExtracted();
  const { plan } = content;

  return (
    <div className="flex flex-col gap-1.5">
      <ol className="flex flex-col gap-1.5">
        {plan.steps.map((step, index) => (
          <StepCard
            change={findRoomChange({ index, plan, room })}
            content={content}
            hasOwnLinks={content.links.some((link) => link.step === index)}
            index={index}
            key={`${step.kind}:${step.title}`}
            language={language}
            links={links[step.kind]}
            moved={changes?.steps[index] ?? null}
            ownLinks={ownLinks[index]}
            step={step}
            students={students}
          />
        ))}
      </ol>
      {changes && changes.gone.length > 0 && (
        <ul
          aria-label={t("Taken out")}
          className="text-muted-foreground flex flex-col px-4 text-sm"
        >
          {changes.gone.map(({ minutes, title }) => (
            <li className="flex min-h-9 items-center justify-between gap-4" key={title}>
              <s lang={language}>{title}</s>
              <s className="font-mono text-xs">{t("{minutes, number} min", { minutes })}</s>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
