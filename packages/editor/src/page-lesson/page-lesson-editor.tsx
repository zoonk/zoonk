"use client";

import { type LessonDraft } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { isSameDraft } from "@zoonk/core/brands/lesson-drafts/merge-draft";
import { FieldError } from "@zoonk/ui/components/field";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { AddMenu } from "./add-menu";
import { ClipDrawer } from "./clip-drawer";
import { LengthNote } from "./length-note";
import { LessonEnd } from "./lesson-end";
import { END, LessonStrip } from "./lesson-strip";
import { MakerBar } from "./maker-bar";
import { type AddedKind, newScreen, placeScreens } from "./new-screen";
import { type PageLessonActions, PageLessonActionsContext } from "./page-lesson-actions";
import { PicturePlace } from "./pick-picture";
import { ScreenEditor } from "./screen-editor";
import { ScreenMenu } from "./screen-menu";
import { TitleField } from "./title-field";
import { type Published, useDraftPublish } from "./use-draft-publish";
import { useFilesOnPage } from "./use-files-on-page";
import { putPicture, useLessonFiles } from "./use-lesson-files";
import { usePlace, useScreenMoves } from "./use-lesson-place";
import { usePictures } from "./use-pictures";
import { useTell } from "./use-problems";
import { type KeptDraft, type WrittenDraft, readKept, useSavedDraft } from "./use-saved-draft";
import { useTabValue } from "./use-tab-value";

type MakerProps = {
  lesson: EditedPageLesson & { draft: LessonDraft };
  /** Whether it says something its page doesn't, each time that changes. */
  onChanged: (isChanged: boolean) => void;
  /** It's on the page. */
  onPublished: (published: Published) => void;
  /** Goes to where the lesson is played as a visitor does. Everything written is saved by then. */
  onTry: () => void;
  /** What someone picked before the lesson had an address of its own, given once. */
  takeFiles?: () => readonly File[];
};

/** Everything someone can do to the lesson, whichever of its screens is on show. */
function useMaker({
  lesson,
  onPublished,
  started,
  takeFiles,
}: Pick<MakerProps, "lesson" | "onPublished" | "takeFiles"> & { started: KeptDraft }) {
  const { canEdit, id } = lesson;

  const pictures = usePictures({
    onAdded: (at, pictureId) => written.update((now) => putPicture(now, { pictureId, place: at })),
    saved: lesson.pictures,
  });

  const written: WrittenDraft = useSavedDraft({ id, onPictures: pictures.add, started });
  const place = usePlace(id, written.draft);
  const { go, index } = place;
  const screen = written.draft.screens[index];
  const after = screen?.id ?? null;
  const files = useLessonFiles({ onAdded: go, pictures, written });
  const publish = useDraftPublish({ id, onMissing: go, onPublished, written });

  /** One pasted or dropped fills an empty picture on show, or comes after it. */
  function takeHere(more: readonly File[]) {
    const isEmpty = screen?.type === "picture" && !pictures.at(screen.id, screen.pictureId).picture;

    if (canEdit && more.length > 0) {
      files.take(more, isEmpty ? { place: screen.id } : { after });
    }
  }

  const takeFirst = useEffectEvent(() => takeHere(takeFiles?.() ?? []));
  useEffect(() => takeFirst(), []);
  useFilesOnPage(takeHere);

  return {
    add: (type: AddedKind) => {
      const added = newScreen(type);

      written.update((now) => ({
        ...now,
        screens: placeScreens({ added: [added], after, screens: now.screens }),
      }));

      go(added.id);
    },
    after,
    files,
    moves: useScreenMoves({ place, written }),
    pictures,
    place,
    publish,
    screen,
    takeHere,
    written,
  };
}

type MakerState = ReturnType<typeof useMaker>;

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
          kind={draft.kind}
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

function CurrentScreen({ maker, onEnter }: { maker: MakerState; onEnter: () => void }) {
  const {
    files,
    moves,
    pictures,
    place: { index },
    publish: { isAsked, problems },
    screen,
    written,
  } = maker;

  const { draft, editScreen } = written;
  const tell = useTell({ asked: isAsked, problems, screenId: screen?.id ?? null });
  const isLater = index < draft.screens.length - 1;

  return (
    screen && (
      <ScreenEditor
        onCropClip={(crop) => files.cropClip(screen.id, crop)}
        onEnter={onEnter}
        onFiles={(more) => files.take(more, { place: screen.id })}
        onOptionFiles={(optionId, more) => files.take(more, { place: optionId })}
        pictures={pictures}
        screen={screen}
        tell={tell}
        tools={
          <ScreenMenu
            hasPicture={
              screen.type === "picture" && pictures.at(screen.id, screen.pictureId).picture !== null
            }
            onAlt={(alt) =>
              editScreen(screen.id, (now) => (now.type === "picture" ? { ...now, alt } : now))
            }
            onEarlier={index > 0 ? () => moves.move(screen.id, -1) : undefined}
            onLater={isLater ? () => moves.move(screen.id, 1) : undefined}
            onRemove={() => moves.remove(screen.id)}
            onReplace={(more) => files.take(more, { place: screen.id })}
            screen={screen}
          />
        }
        written={written}
      />
    )
  );
}

function Bar({
  lesson: { course, id, isEdited },
  maker,
  onChanged,
  onNext,
  onTry,
  started,
}: Pick<MakerProps, "lesson" | "onChanged" | "onTry"> & {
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
  useEffect(() => tellChanged(isChanged), [isChanged]);

  async function tryIt() {
    setIsLeaving(true);
    const isSaved = await flush();
    setIsLeaving(false);

    if (isSaved) {
      setTried("1");
      onTry();
    }
  }

  return (
    <MakerBar
      canPublish={isNew ? tried !== null && !onNext : isChanged}
      canTry={!pictures.isSending}
      isLeaving={isLeaving}
      isOffline={problem === "offline"}
      onNext={onNext}
      onPublish={() => publish.press({ isNew })}
      onTry={() => void tryIt()}
      publishing={publish.publishing}
    />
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
  const t = useExtracted();
  const box = useRef<HTMLDivElement>(null);
  const maker = useMaker({ ...props, started });
  const { files, place, publish, screen, takeHere, written } = maker;
  const { draft, edit, theirsAt } = written;
  const { language, screens } = draft;
  const { canEdit } = props.lesson;
  const { isAsked, problems, publishing } = publish;
  const tell = useTell({ asked: isAsked, problems, screenId: null });
  const goOn = () => place.go(screens[place.index + 1]?.id ?? END);

  return (
    <>
      <div className="flex flex-col gap-4 sm:gap-5" ref={box}>
        <TitleField
          disabled={!canEdit}
          language={language}
          onChange={(title) => edit({ title })}
          problem={tell("title")}
          theirs={theirsAt("title")}
          value={draft.title}
        />
        <fieldset className="contents" disabled={!canEdit || publishing}>
          {screens.length > 0 && <Strip maker={maker} numbers={props.lesson.numbers} />}
          {tell("screens") && <FieldError>{tell("screens")}</FieldError>}
          <LengthNote kind={draft.kind} screens={screens.length} />
          {screens.length === 0 && (
            <PicturePlace multiple onFiles={takeHere} title={t("Add photos, screenshots or clips")}>
              {draft.kind === "howTo"
                ? t("First what they’ll have at the end. Then only what people wouldn’t guess.")
                : t("In the order you’d tell it")}
            </PicturePlace>
          )}
          <CurrentScreen
            maker={maker}
            onEnter={() => {
              goOn();

              // The next one is drawn by then, so someone types line after line.
              requestAnimationFrame(() => focusFirstField(box.current));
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

/**
 * Makes a lesson of a company's page out of its real pictures: all of them on one line, the one on
 * show large, and what it leads to at the end.
 */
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
