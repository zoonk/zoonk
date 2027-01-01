"use client";

import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { isSameDraft } from "@zoonk/core/brands/lesson-drafts/merge-draft";
import { FieldError } from "@zoonk/ui/components/field";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AddMenu } from "./add-menu";
import { ClipDrawer } from "./clip-drawer";
import { CoverField } from "./cover-field";
import { CoverPicker } from "./cover-picker";
import { CurrentScreen } from "./current-screen";
import { FirstPictures } from "./first-pictures";
import { LengthNote } from "./length-note";
import { LessonEnd } from "./lesson-end";
import { END, LessonStrip } from "./lesson-strip";
import { MakerBar } from "./maker-bar";
import { type PageLessonActions, PageLessonActionsContext } from "./page-lesson-actions";
import { TitleField } from "./title-field";
import { type MakerProps, type MakerState, useMaker } from "./use-maker";
import { useTell } from "./use-problems";
import { type KeptDraft, readKept } from "./use-saved-draft";
import { useTabValue } from "./use-tab-value";

function Strip({ maker, numbers }: Pick<EditedPageLesson, "numbers"> & { maker: MakerState }) {
  const {
    add,
    after,
    files,
    moves,
    pictures,
    place: { current, go },
    publish: { isAsked, problems },
    written: { draft },
  } = maker;

  const places = problems.flatMap(({ field, screenId }) =>
    field.startsWith("action") ? [END] : (screenId ?? []),
  );

  return (
    <LessonStrip
      add={
        <AddMenu
          onAdd={add}
          onFiles={(more) => files.take(more, { after })}
          screens={draft.screens}
        />
      }
      current={current}
      numbers={numbers}
      onPick={go}
      onReorder={moves.reorder}
      pictures={pictures}
      problems={new Set(isAsked ? places : [])}
      screens={draft.screens}
    />
  );
}

function Bar({
  lesson: { course, id, isEdited },
  maker,
  onChanged,
  onDone,
  onNext,
  onTry,
  started,
}: Pick<MakerProps, "lesson" | "onChanged" | "onDone" | "onTry"> & {
  maker: MakerState;
  onNext?: () => void;
  started: KeptDraft;
}) {
  const {
    pictures,
    publish,
    written: { draft, flush, problem },
  } = maker;

  const [tried, setTried] = useTabValue(`page-lesson-tried:${id}`);
  const [isLeaving, setIsLeaving] = useState(false);
  const isNew = course === null;
  const isChanged = isEdited || !isSameDraft(draft, started.draft);

  const tellChanged = useEffectEvent((now: boolean) => onChanged(now));

  useEffect(() => {
    tellChanged(isChanged);
  }, [isChanged]);

  async function leave(go: () => void) {
    setIsLeaving(true);
    const isSaved = await flush();
    setIsLeaving(false);

    if (isSaved) {
      go();
    }
  }

  const tryIt = () =>
    leave(() => {
      setTried("1");
      onTry();
    });

  return (
    <MakerBar
      canPublish={isNew ? tried !== null && !onNext : isChanged}
      canTry={!pictures.isSending}
      isLeaving={isLeaving}
      isOffline={problem === "offline"}
      onDone={onDone && (() => void leave(onDone))}
      onNext={onNext}
      onPublish={() => publish.press({ isNew })}
      onTry={() => void tryIt()}
      publishing={publish.publishing}
    />
  );
}

/** What finds the lesson on the page: its name, and its cover beside it. */
function Heading({
  disabled,
  maker: {
    cover: { hasCover, isPicking, offered, picture, setIsPicking },
    publish: { isAsked, problems },
    written: { draft, edit, theirsAt },
  },
}: {
  disabled: boolean;
  maker: MakerState;
}) {
  const tell = useTell({ asked: isAsked, problems, screenId: null });
  const problemId = useId();
  const { cover, screens } = draft;
  const problem = tell("cover");

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1 sm:gap-x-4">
      {hasCover && screens.length > 0 && (
        <CoverField
          cover={cover}
          disabled={disabled}
          onOpen={() => setIsPicking(true)}
          picture={picture}
          problemId={problem && problemId}
        />
      )}
      <div className="min-w-0 flex-1">
        <TitleField
          disabled={disabled}
          language={draft.language}
          onChange={(title) => edit({ title })}
          problem={tell("title")}
          theirs={theirsAt("title")}
          value={draft.title}
        />
      </div>
      {problem && (
        <FieldError className="w-full" id={problemId}>
          {problem}
        </FieldError>
      )}
      {isPicking && (
        <CoverPicker
          current={cover}
          onClose={() => setIsPicking(false)}
          onPick={(picked) => edit({ cover: picked })}
          photo={offered}
        />
      )}
    </div>
  );
}

/** A screen's line, or where the lesson leads. Never the place for its picture, which comes before both. */
function focusFirstField(box: HTMLElement | null) {
  const field =
    box?.querySelector<HTMLElement>("[data-line-field]") ??
    box?.querySelector<HTMLElement>("input:not([type=file])");

  field?.focus();
}

function Maker({ onTry, started, ...props }: MakerProps & { started: KeptDraft }) {
  const box = useRef<HTMLDivElement>(null);
  const maker = useMaker({ ...props, started });
  const { files, place, publish, screen, takeHere, written } = maker;
  const { draft } = written;
  const { screens } = draft;
  const { canEdit } = props.lesson;
  const { isAsked, problems, publishing } = publish;
  const tell = useTell({ asked: isAsked, problems, screenId: null });
  const goOn = () => place.go(screens[place.index + 1]?.id ?? END);

  return (
    <>
      <div className="flex flex-col gap-4 sm:gap-5" ref={box}>
        <Heading disabled={!canEdit} maker={maker} />
        <fieldset className="contents" disabled={!canEdit || publishing}>
          {screens.length > 0 && <Strip maker={maker} numbers={props.lesson.numbers} />}
          {tell("screens") && <FieldError>{tell("screens")}</FieldError>}
          <LengthNote draft={draft} />
          {screens.length === 0 && (
            <FirstPictures
              kind={draft.kind}
              onCode={() => maker.add("terminal")}
              onFiles={takeHere}
            />
          )}
          <CurrentScreen
            maker={maker}
            onEnter={() => {
              // Drawn at once, so whatever someone types next lands in the next one.
              flushSync(goOn);
              focusFirstField(box.current);
            }}
          />
          {screens.length > 0 && !screen && (
            <LessonEnd pictures={maker.pictures} publish={publish} written={written} />
          )}
        </fieldset>
      </div>
      {canEdit && screens.length > 0 && (
        <Bar
          lesson={props.lesson}
          maker={maker}
          onChanged={props.onChanged}
          onDone={props.onDone}
          onNext={screen ? goOn : undefined}
          onTry={onTry}
          started={started}
        />
      )}
      {files.video && (
        <ClipDrawer
          file={files.video.file}
          key={files.video.place}
          onClose={files.video.onClose}
          onCut={files.video.onCut}
        />
      )}
    </>
  );
}

export function PageLessonEditor({
  actions,
  ...props
}: MakerProps & { actions: PageLessonActions }) {
  const { draft, id } = props.lesson;
  const isMounted = useIsMounted();
  const kept = useMemo(() => (isMounted ? readKept(id) : null), [id, isMounted]);
  const saved = useMemo(() => ({ draft, was: draft }), [draft]);

  return (
    <PageLessonActionsContext value={actions}>
      <Maker key={kept ? "kept" : String(isMounted)} {...props} started={kept ?? saved} />
    </PageLessonActionsContext>
  );
}
