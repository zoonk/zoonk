"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PrintNow } from "@zoonk/print/print-now";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { OfficialCredit, OfficialText } from "../library/official-text";
import { BringList } from "./bring-list";
import { ChangeIt } from "./change-it";
import { CreateLesson } from "./create-lesson";
import { NewerNotice } from "./newer-notice";
import { NotWritten } from "./not-written";
import { EditOwnLinks, StepOwnLinks } from "./own-links";
import { OwnVersion } from "./own-version";
import { PickTime, useTimeName } from "./pick-time";
import { PlanBar } from "./plan-bar";
import { PlanMenu } from "./plan-menu";
import { type PlanView, getLength, isToCreate } from "./plan-parts";
import { ClassPages } from "./print-class";
import { ReviewWords } from "./review-words";
import { useStepLinks } from "./step-links";
import { StepList } from "./step-list";
import { type PlanActions, usePlanActions } from "./use-plan-actions";
import { usePlanLinks } from "./use-plan-links";

/** Changing it in the teacher's words, for whoever may and whose school lets them ask AI. */
function Change({ actions, view }: { actions: PlanActions; view: PlanView }) {
  const t = useExtracted();
  const { draft, page, schoolClass, seen } = view;
  const at = seen ?? actions.time;
  const lasts = getLength(at);
  const isTooLong = lasts !== null && page.content !== null && page.content.minutes > lasts;

  const mayAsk = draft
    ? at !== null && schoolClass.asksAi
    : Boolean(seen?.may.askAi) && !seen?.may.read;

  const again = draft?.isAgain ? t("Another activity") : null;

  return (
    mayAsk && (
      <ChangeIt
        busy={actions.busyWith === "ask"}
        key={seen?.revision}
        onChange={actions.ask}
        onUndo={seen?.undoes ? actions.undo : null}
        said={seen?.said ?? null}
        suggested={
          isTooLong ? t("I only have {minutes, number} minutes", { minutes: lasts }) : again
        }
      />
    )
  );
}

/** With none of our plans, a class is its topic, as the curriculum says it. */
function PlannedTopic({ item: { code, language, title } }: Pick<PlanView["page"], "item">) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-reading">
        <ItemLine locale={language} text={title} />
      </p>
      {code && <span className="text-muted-foreground font-mono text-sm">{code}</span>}
    </div>
  );
}

/** The class itself, with what to bring and who needs it another way beside it. */
function PlanBody({
  actions,
  fit,
  onPick,
  onWrite,
  ready,
  view,
  words,
}: {
  actions: PlanActions;
  fit: React.ReactNode;
  onPick: () => void;
  onWrite: (words: string) => void;
  ready: React.ReactNode;
  view: PlanView;
  words: string;
}) {
  const { page, schoolClass, seen } = view;
  const { changes, content, item, shared, wait } = page;
  const language = shared?.language ?? item.language;
  const linkChanges = usePlanLinks(view);
  const links = useStepLinks({ page, planId: seen?.id ?? null, schoolClass });

  if (!schoolClass.hasLessons) {
    return <PlannedTopic item={item} />;
  }

  if (!content) {
    return (
      <div className="flex flex-col gap-9">
        {view.draft && <OfficialText item={item} />}
        {wait && (
          <NotWritten isWriting={item.isWriting} wait={wait}>
            {isToCreate(view) && (
              <CreateLesson actions={actions} onPick={onPick} schoolClass={schoolClass} />
            )}
          </NotWritten>
        )}
        {ready}
        {view.draft && <OfficialCredit item={item} />}
      </div>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
      <div className="flex min-w-0 flex-col gap-6">
        <div
          aria-busy={actions.busyWith === "ask"}
          className={cn("transition-opacity", actions.busyWith === "ask" && "opacity-50")}
        >
          <StepList
            changes={changes}
            content={content}
            language={language}
            links={links}
            ownLinks={content.plan.steps.map((step, index) =>
              linkChanges ? (
                <EditOwnLinks
                  changes={linkChanges}
                  key={`${step.kind}:${step.title}`}
                  links={content.links}
                  step={index}
                />
              ) : (
                <StepOwnLinks
                  key={`${step.kind}:${step.title}`}
                  links={content.links}
                  step={index}
                />
              ),
            )}
            room={schoolClass.room}
            students={schoolClass.students}
          />
        </div>
        <Change actions={actions} view={view} />
        {seen?.review && (
          <ReviewWords
            busy={actions.busyWith === "save"}
            onSend={
              seen.may.read
                ? null
                : () => actions.write({ onDone: () => onWrite(""), state: null, words })
            }
            onWrite={onWrite}
            planner={seen.planner}
            reads={seen.may.read}
            review={seen.review}
            written={words}
          />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-9">
        <BringList language={language} plan={content.plan} students={schoolClass.students} />
        {fit}
      </div>
    </div>
  );
}

/** The class with its day. About to be created, its day is beside the button. */
function useClassName({ draft, page, schoolClass: { className, today } }: PlanView) {
  const nameTime = useTimeName(today);

  return (at: { day: string; starts: string | null } | null) =>
    at && !isToCreate({ draft, page }) ? `${className}, ${nameTime(at)}` : className;
}

/**
 * One class on one page, whether it's about to be planned, planned, taught or read by whoever looks after the
 * school's classes.
 */
export function PlanScreen({
  fit,
  ready = null,
  ...view
}: PlanView & {
  fit: React.ReactNode;
  /** What can be taught already while the plan is being written. */
  ready?: React.ReactNode;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { back, draft, page, schoolClass, seen } = view;
  const { content, item, names, newer, shared } = page;
  const actions = usePlanActions(view);
  const [isPicking, setIsPicking] = useState(false);
  const [words, setWords] = useState("");

  const at = seen ?? actions.time;
  const language = shared?.language ?? item.language;
  const nameClass = useClassName(view);
  const when = nameClass(at);
  const isUnwritten = schoolClass.hasLessons && !content;

  const name = (localized: Record<string, string>) =>
    readName({ language: locale, languages: schoolClass.languages, name: localized });

  return (
    <PlaceChildPage
      actions={<PlanMenu onPick={() => setIsPicking(true)} onRemove={actions.remove} view={view} />}
      back={back}
      bar={<PlanBar {...view} actions={actions} onDone={() => setWords("")} words={words} />}
      action={
        content && (
          <Button
            busy={actions.busyWith === "print"}
            onClick={actions.print}
            size="lg"
            variant="outline"
          >
            <PrinterIcon aria-hidden="true" data-icon="inline-start" />
            {t({ description: "Prints this page.", message: "Print" })}
          </Button>
        )
      }
      subtitle={isUnwritten && when}
      title={isUnwritten ? <ItemLine locale={item.language} text={item.title} /> : when}
    >
      {newer && seen && (
        <NewerNotice
          busy={actions.busyWith !== null}
          canTake={seen.may.change}
          language={language}
          newer={newer}
          onAnswer={actions.answerNewer}
        />
      )}
      <OwnVersion view={view} />
      {draft && !at && (
        <p className="text-muted-foreground text-sm" role="status">
          {t("This class has no free time in the next weeks.")}
        </p>
      )}
      <PlanBody
        actions={actions}
        fit={fit}
        onPick={() => setIsPicking(true)}
        onWrite={setWords}
        ready={ready}
        view={view}
        words={words}
      />
      {isPicking && (
        <PickTime
          canTrade={seen !== null}
          current={at}
          names={names}
          onClose={() => setIsPicking(false)}
          onPick={(time) => {
            setIsPicking(false);
            actions.move(time);
          }}
          times={schoolClass.times}
          title={t("Another time")}
          today={schoolClass.today}
        />
      )}
      {actions.isPrinting && content && (
        <PrintNow onDone={actions.donePrinting}>
          <ClassPages
            content={content}
            details={[
              `${name(schoolClass.subjectName)}, ${name(schoolClass.gradeName)}`,
              item.code ?? item.title,
            ]}
            language={language}
            schoolClass={schoolClass}
            starts={at?.starts ?? null}
            title={when}
          />
        </PrintNow>
      )}
    </PlaceChildPage>
  );
}
