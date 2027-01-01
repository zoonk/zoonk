"use client";

import { getTeachPath } from "@/lib/school-paths";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PrinterIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { TopicPicture } from "../look/picture";
import { ThingHead } from "../look/thing-head";
import { BringRow } from "./bring-row";
import { ChangeSheet } from "./change-sheet";
import { MakingPlan, WaitLine } from "./making-plan";
import { NewerNotice } from "./newer-notice";
import { OwnWords } from "./own-words";
import { PickTime } from "./pick-time";
import { PlanBar } from "./plan-bar";
import { PlanLine } from "./plan-line";
import { PlanMenu } from "./plan-menu";
import {
  type PlanContent,
  type PlanView,
  getLength,
  isSentBack,
  isToPrepare,
  isToRead,
} from "./plan-parts";
import { PlanSteps } from "./plan-steps";
import { PrintPlan } from "./print-plan";
import { ReviewTalk } from "./review-talk";
import { StepSheet } from "./step-sheet";
import { type PlanActions, usePlanActions } from "./use-plan-actions";
import { WordsSheet } from "./words-sheet";

type Open = "change" | "time" | "words" | { step: number };

/** What the teacher asked for last, and the way back from it. */
function LastChange({ actions, view: { page, seen } }: { actions: PlanActions; view: PlanView }) {
  const t = useExtracted();
  const gone = page.changes?.gone ?? [];

  if (!seen.undoes || !seen.may.change) {
    return null;
  }

  return (
    <div className="bg-muted/60 max-w-column flex items-center gap-3 rounded-xl py-2 ps-5 pe-2">
      <span className="flex min-w-0 flex-1 flex-col text-base" role="status">
        <span>{seen.said ? <q>{seen.said}</q> : t("Changed")}</span>
        {gone.length > 0 && (
          <span className="text-muted-foreground text-sm" lang={page.shared?.language}>
            <s>{gone.map(({ title }) => title).join(", ")}</s>
          </span>
        )}
      </span>
      <Button disabled={actions.busy} onClick={actions.undo} size="lg" variant="ghost">
        <Undo2Icon aria-hidden="true" data-icon="inline-start" />
        {t("Undo")}
      </Button>
    </div>
  );
}

/** The class as its steps, what to take and who needs it another way. */
function PlanBody({
  actions,
  content,
  fit,
  language,
  onOpen,
  view,
}: {
  actions: PlanActions;
  content: PlanContent;
  fit: React.ReactNode;
  language: string;
  onOpen: (open: Open) => void;
  view: PlanView;
}) {
  const { page, seen } = view;

  return (
    <>
      <LastChange actions={actions} view={view} />
      <div
        aria-busy={actions.busy}
        className={cn("transition-opacity", actions.busy && "opacity-50")}
      >
        <PlanSteps
          changes={page.changes}
          content={content}
          language={language}
          onOpen={(step) => onOpen({ step })}
        />
      </div>
      <ListGroup className="max-w-column">
        <BringRow language={language} plan={content.plan} students={seen.class.students} />
        {fit}
      </ListGroup>
    </>
  );
}

/** What's open over the plan. */
function PlanSheets({
  actions,
  language,
  onOpen,
  open,
  view,
}: {
  actions: PlanActions;
  language: string;
  onOpen: (open: Open | null) => void;
  open: Open | null;
  view: PlanView;
}) {
  const t = useExtracted();
  const { page, seen } = view;
  const close = () => onOpen(null);
  const lasts = getLength(seen);
  const reads = isToRead(seen);

  if (open === null) {
    return null;
  }

  if (typeof open === "object") {
    return (
      <StepSheet
        at={open.step}
        language={language}
        onAt={(step) => onOpen({ step })}
        onClose={close}
        view={view}
      />
    );
  }

  if (open === "time") {
    return (
      <PickTime
        current={seen}
        names={page.names}
        onClose={close}
        onPick={(time) => {
          close();
          actions.move(time);
        }}
        times={seen.class.times}
        today={seen.class.today}
      />
    );
  }

  return open === "change" ? (
    <ChangeSheet
      busy={actions.busy}
      onChange={(said) => actions.ask(said, close)}
      onClose={close}
      tooLongFor={lasts !== null && (page.content?.minutes ?? 0) > lasts ? lasts : null}
    />
  ) : (
    <WordsSheet
      busy={actions.busy}
      onClose={close}
      onSend={(words) => actions.write({ onDone: close, state: reads ? "asked" : null, words })}
      title={reads ? t("What should change?") : t("Write back")}
    />
  );
}

/** One class on one page: planned, being made, taught, or read by whoever looks after the school's classes. */
export function PlanScreen({
  fit,
  ready,
  ...view
}: PlanView & {
  /** Who needs it another way. */
  fit: React.ReactNode;
  /** What can be taught already while the plan is being made. */
  ready: React.ReactNode;
}) {
  const t = useExtracted();
  const { back, page, seen } = view;
  const { content, item, newer, shared, wait } = page;
  const actions = usePlanActions(view);
  const [open, setOpen] = useState<Open | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const language = shared?.language ?? item.language;
  const { hasLessons, languages, subjectKey } = seen.class;
  const line = <PlanLine onPick={() => setOpen("time")} view={view} />;
  const isAhead = isToPrepare(view);
  const print = () => setIsPrinting(true);
  const isMaking = hasLessons && !content && wait?.kind === "writing";

  return (
    <PlaceChildPage
      actions={
        <>
          {content && !isAhead && (
            <Button onClick={print} size="bar" variant="outline">
              <PrinterIcon aria-hidden="true" data-icon="inline-start" />
              {t({ description: "Prints this page.", message: "Print" })}
            </Button>
          )}
          <PlanMenu
            actions={actions}
            teachPath={isAhead ? getTeachPath(seen.id) : undefined}
            view={view}
          />
        </>
      }
      back={back}
      bar={
        <PlanBar
          actions={actions}
          onChange={() => setOpen("change")}
          onPrint={isAhead ? print : undefined}
          onWrite={() => setOpen("words")}
          view={view}
        />
      }
      header={
        isMaking ? (
          <MakingPlan item={item} line={line} />
        ) : (
          <ThingHead
            art={
              item.isShared ? (
                <TopicPicture
                  className="size-full"
                  languages={languages}
                  picture={item.picture}
                  subjectKey={subjectKey}
                />
              ) : (
                <TopicPicture
                  className="size-full"
                  picture={getKindPicture("plan")}
                  subjectKey=""
                />
              )
            }
            line={line}
            title={<span lang={item.language}>{item.title}</span>}
          />
        )
      }
    >
      {newer && (
        <NewerNotice
          busy={actions.busy}
          canTake={seen.may.change}
          language={language}
          newer={newer}
          onAnswer={actions.answerNewer}
        />
      )}
      {seen.review && <ReviewTalk isWaiting={isSentBack(seen)} review={seen.review} />}
      {content ? (
        <PlanBody
          actions={actions}
          content={content}
          fit={fit}
          language={language}
          onOpen={setOpen}
          view={view}
        />
      ) : (
        <>
          {ready}
          {hasLessons && wait && <WaitLine wait={wait} />}
          {!isMaking && (
            <OwnWords
              key={`${seen.id}:${item.id}`}
              mayWrite={seen.may.change}
              revision={seen.revision}
              sessionId={seen.id}
              words={seen.words}
            />
          )}
        </>
      )}
      <PlanSheets actions={actions} language={language} onOpen={setOpen} open={open} view={view} />
      {isPrinting && content && (
        <PrintPlan
          content={content}
          language={language}
          onDone={() => setIsPrinting(false)}
          view={view}
        />
      )}
    </PlaceChildPage>
  );
}
