"use client";

import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { MAX_CHANGED_QUESTIONS } from "@zoonk/core/brands/courses/line-limits";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { usePublish } from "../changes/use-publish";
import { DrawnLessonEditor } from "../drawn-lesson/drawn-lesson-editor";
import { type LessonMissing, findLessonMissing } from "./draft-checks";
import { type DraftIdea, type LessonDraft, NO_DRAFT } from "./draft-schema";
import {
  type ScreenView,
  countChangedQuestions,
  viewIdeas,
  viewQuestions,
  viewScreens,
} from "./draft-views";
import { listLines } from "./layout";
import { LessonActionsContext, type LessonEditorActions, useLessonActions } from "./lesson-actions";
import { LessonHistory } from "./lesson-history";
import { LessonTopics } from "./lesson-topics";
import { OtherWays } from "./other-ways";
import { PracticeQuestions } from "./practice-questions";
import { useAskedScreen } from "./screen-address";
import { readScreenBlocks } from "./screen-layout";
import { ScreenList } from "./screen-list";
import { toSentLesson } from "./to-sent-lesson";
import { readKeptDraft, useLessonDraft } from "./use-lesson-draft";
import { useAskFor, useQuestionParts } from "./use-lesson-parts";

function ScreenLinks({ keys, names }: { keys: readonly string[]; names: readonly string[] }) {
  const t = useExtracted();

  return (
    <nav aria-label={t("Screens")} className="sticky top-20 hidden lg:block">
      <ol className="flex flex-col">
        {keys.map((key, index) => (
          <li key={key}>
            <a
              className="hover:bg-muted focus-visible:ring-ring/50 flex gap-3 rounded-lg px-2.5 py-2 text-sm outline-none focus-visible:ring-[3px]"
              href={`#${key}`}
            >
              <span className="text-muted-foreground w-4 shrink-0 font-mono text-xs leading-5 tabular-nums">
                {index + 1}
              </span>
              <span className="truncate">{names[index]}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * Shows what keeps the lesson from going live, and puts the keyboard there. Only a press of Publish
 * does: moving on to the next gap as they fill one would take the field from under their typing.
 */
function useShowMissing(refusals: number) {
  const lesson = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const place = refusals > 0 && lesson.current?.querySelector("[data-missing]");

    if (!place) {
      return;
    }

    place.scrollIntoView({ block: "center" });
    place.querySelector<HTMLElement>("button, textarea")?.focus({ preventScroll: true });
  }, [refusals]);

  return lesson;
}

/** Once, since each publish gives the screens new ids. */
function useShowAsked(screens: BrandLessonDetail["screens"]) {
  const asked = useAskedScreen();

  const show = useEffectEvent(() => {
    const screen = screens.find(({ id }) => id === asked);

    if (screen) {
      document.querySelector(`#${CSS.escape(screen.key)}`)?.scrollIntoView();
    }
  });

  useEffect(() => show(), []);
}

/** What someone else changed first is told on its line, which may be far from the button. */
function useShowTheirs(publishing: boolean) {
  const wasPublishing = useRef(false);

  useEffect(() => {
    if (wasPublishing.current && !publishing) {
      document.querySelector("[data-their-change]")?.scrollIntoView({ block: "center" });
    }

    wasPublishing.current = publishing;
  }, [publishing]);
}

function useScreenName() {
  const t = useExtracted();

  return ({ content, kind }: ScreenView, ideas: readonly DraftIdea[]): string => {
    const lines = listLines(readScreenBlocks({ content, kind }));
    const first = lines.find((line) => line.text.trim() !== "")?.text;

    const idea =
      kind === "summary" ? ideas.find(({ text }) => text.trim() !== "")?.text : undefined;

    return withoutBold(first ?? idea ?? "") || t("New screen");
  };
}

function toCardKey(missing: LessonMissing): string {
  return "key" in missing ? missing.key : missing.kind;
}

function useLessonPublish({
  lesson,
  written,
}: {
  lesson: BrandLessonDetail;
  written: ReturnType<typeof useLessonDraft>;
}) {
  const t = useExtracted();
  const actions = useLessonActions();
  const { preparing, publish, publishing } = usePublish(actions);
  const [missing, setMissing] = useState<LessonMissing | null>(null);
  const [refusals, setRefusals] = useState(0);
  const { draft, refuse, settle, startPress } = written;
  const now = missing && findLessonMissing(draft, lesson);
  // Told on the card they were refused for, so one they add next doesn't open in red.
  const left = now && toCardKey(now) === toCardKey(missing) ? now : null;

  return {
    missing: left,
    preparing,
    publish: () => {
      const lacks = findLessonMissing(draft, lesson);
      setMissing(lacks);

      if (lacks) {
        setRefusals((count) => count + 1);
      } else {
        const pressed = startPress();
        const { requestKey } = pressed;

        publish({
          message: t("The lesson is updated"),
          onPublished: (kept) => settle(pressed, kept),
          onRefused: refuse,
          save: () => actions.publish(toSentLesson({ draft: pressed, lesson, requestKey })),
        });
      }
    },
    publishing,
    refusals,
  };
}

function Editor({
  canEdit: mayEdit,
  coursePath,
  hasReview,
  lesson,
  started,
}: {
  canEdit: boolean;
  coursePath: string;
  hasReview: boolean;
  lesson: BrandLessonDetail;
  started: LessonDraft;
}) {
  const t = useExtracted();
  const actions = useLessonActions();
  const written = useLessonDraft({ lesson, started });
  const { discard, draft, isChanged, update } = written;

  const { missing, preparing, publish, publishing, refusals } = useLessonPublish({
    lesson,
    written,
  });

  const place = useShowMissing(refusals);
  useShowTheirs(publishing);
  useShowAsked(lesson.screens);
  const questions = useQuestionParts(written);
  const askFor = useAskFor({ lesson, written });
  const toName = useScreenName();
  const canEdit = mayEdit && !publishing;
  const views = viewScreens({ draft, screens: lesson.screens });
  const { list } = viewIdeas({ draft, ideas: lesson.ideas });
  const names = views.map((view) => toName(view, list));
  const { language } = lesson;

  return (
    <>
      <div
        className={cn(
          "grid items-start gap-8",
          views.length > 0
            ? "lg:grid-cols-[13rem_minmax(0,38rem)]"
            : "lg:grid-cols-[minmax(0,38rem)]",
        )}
        ref={place}
      >
        {views.length > 0 && <ScreenLinks keys={views.map(({ key }) => key)} names={names} />}
        <div className="flex min-w-0 flex-col gap-12">
          <ScreenList
            canEdit={canEdit}
            lesson={lesson}
            missing={missing}
            names={names}
            refusals={refusals}
            views={views}
            written={written}
          />
          {hasReview && views.length > 0 && (
            <PracticeQuestions
              answers={{ canEdit, draft, language, update }}
              askFor={askFor.question}
              canEdit={canEdit}
              language={language}
              missing={missing}
              onAdd={questions.add}
              onDelete={questions.remove}
              onEdit={questions.edit}
              refusals={refusals}
              room={
                MAX_CHANGED_QUESTIONS -
                countChangedQuestions({ draft, questions: lesson.questions })
              }
              views={viewQuestions({ draft, questions: lesson.questions })}
            >
              <LessonTopics
                canEdit={canEdit}
                draft={draft}
                language={language}
                topics={lesson.topics}
                update={update}
              />
            </PracticeQuestions>
          )}
          <OtherWays coursePath={coursePath} lessons={lesson.otherWays} />
          <LessonHistory actions={actions} canUndo={canEdit} history={lesson.history} />
        </div>
      </div>
      {mayEdit && (
        <BottomBar note={preparing && t("Making the new pictures and audio. It takes a minute.")}>
          <BottomBarActions>
            {isChanged && !publishing && (
              <Button onClick={discard} variant="outline">
                {t({ description: "Throws away edits that aren't live yet.", message: "Discard" })}
              </Button>
            )}
            <EnterButton busy={publishing} disabled={!isChanged} onClick={publish}>
              {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}

/**
 * A lesson as learners read it, whole on one page. Picking a part changes it in place, and
 * publishing puts every change live together. One on a drawing is read and changed a screen at a time. What this device kept from before opens with it.
 */
export function LessonEditor({
  actions,
  canEdit,
  coursePath,
  hasReview = true,
  lesson,
}: {
  actions: LessonEditorActions;
  canEdit: boolean;
  /** Where the app shows the lesson's course; each lesson is one step below it, by its id. */
  coursePath: string;
  hasReview?: boolean;
  lesson: BrandLessonDetail;
}) {
  const isMounted = useIsMounted();

  const kept = useMemo(
    () => (isMounted && canEdit ? readKeptDraft(lesson.id) : null),
    [canEdit, isMounted, lesson.id],
  );

  const { drawn } = lesson;
  const { publishDrawn } = actions;

  if (drawn && publishDrawn) {
    return (
      <LessonActionsContext value={actions}>
        <DrawnLessonEditor
          canEdit={canEdit}
          detail={drawn}
          isMounted={isMounted}
          lesson={lesson}
          publish={publishDrawn}
        />
      </LessonActionsContext>
    );
  }

  return (
    <LessonActionsContext value={actions}>
      <Editor
        canEdit={canEdit}
        coursePath={coursePath}
        hasReview={hasReview}
        key={kept ? "kept" : "new"}
        lesson={lesson}
        started={kept ?? NO_DRAFT}
      />
    </LessonActionsContext>
  );
}
