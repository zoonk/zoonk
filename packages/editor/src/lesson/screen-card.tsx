"use client";

import { getHighlightField } from "@zoonk/core/brands/courses/screen-highlight";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { Button } from "@zoonk/ui/components/button";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { useExtracted } from "next-intl";
import { Suspense, useId, useState } from "react";
import { TheirChange } from "../changes/their-change";
import { type BlocksProps, ContentBlocks } from "./content-blocks";
import { type Edit } from "./content-paths";
import { toScreenPlace } from "./draft-answers";
import { type ScreenView } from "./draft-views";
import { type ScreenEdit } from "./draft-writes";
import { type Block, findUntold, isAbsent } from "./layout";
import { type LineMarks } from "./line-marks";
import { type AnswersEdit, SavedAnswers } from "./saved-answers";
import { readScreenBlocks } from "./screen-layout";
import { ScreenMenu } from "./screen-menu";
import { ScreenPicture } from "./screen-picture";
import { ScreenSource, SourcePicker } from "./source-picker";
import { useStaysOpen } from "./use-stays-open";

/** Screens whose own words can sit beside a picture. */
const PICTURE_KINDS: ReadonlySet<ScreenView["kind"]> = new Set([
  "check",
  "explanation",
  "hook",
  "workedExample",
]);

function canHavePicture({ content, kind, picture }: ScreenView): boolean {
  const options = Array.isArray(content.options) ? content.options : [];
  const areShown = options.some((option) => isJsonObject(option) && option.picture !== undefined);

  // A picture its screen numbers the parts of is what the screen asks about.
  const hasOwn = picture === null || isJsonObject(content.image);
  return PICTURE_KINDS.has(kind) && !areShown && hasOwn;
}

function toMissingLine(block: Block | undefined): "context" | "title" | null {
  const hint = block?.kind === "line" ? block.line.hint : null;
  return hint === "title" || hint === "context" ? hint : null;
}

/** What the card shows, and the line it leaves out until someone asks for it. */
function readShownBlocks({ content, kind, live }: ScreenView, isOpened: boolean) {
  const blocks = readScreenBlocks({ content, kind });
  const absent = blocks.find((block) => isAbsent(block, live?.content ?? null));

  return isOpened || !absent
    ? { blocks }
    : { absent, blocks: blocks.filter((block) => block !== absent) };
}

function withoutDrawing({ explore: _explore, visual: _visual, ...content }: JsonObject) {
  return content;
}

/** The text of a screen that can have a frame and an underline, with the ones it has. */
function toMarked(
  { beside, kind, live }: ScreenView,
  onChange: (edit: ScreenEdit) => void,
): { marks: LineMarks; path: string } | undefined {
  const path = getHighlightField(kind);

  return path === null
    ? undefined
    : {
        marks: {
          example: beside.example,
          icon: beside.hasIcon ? (live?.icon ?? null) : null,
          onChange: (marks) => onChange((view) => ({ beside: { ...view.beside, ...marks } })),
          underline: beside.underline,
        },
        path,
      };
}

function CardMenu({
  onChange,
  onPicture,
  view,
  ...menu
}: Omit<
  React.ComponentProps<typeof ScreenMenu>,
  "hasPicture" | "onPicture" | "onTakeIconOff" | "onTakeOff"
> & { onChange: (edit: ScreenEdit) => void; onPicture: () => void; view: ScreenView }) {
  const { beside, content, isDrawn, picture } = view;
  const hasDrawing = content.visual !== undefined || content.explore !== undefined;

  return (
    <div className="absolute inset-e-2 top-2 z-10 sm:inset-e-3 sm:top-3">
      <ScreenMenu
        {...menu}
        hasPicture={picture !== null || isDrawn}
        onPicture={canHavePicture(view) ? onPicture : undefined}
        onTakeIconOff={
          beside.hasIcon
            ? () => onChange((now) => ({ beside: { ...now.beside, hasIcon: false } }))
            : undefined
        }
        onTakeOff={
          hasDrawing
            ? () => onChange((now) => ({ content: withoutDrawing(now.content) }))
            : undefined
        }
      />
    </div>
  );
}

/** What someone else did to the screen while this person had it open. */
function TeammateNotes({
  canEdit,
  onDelete,
  onTakeTheirs,
  view: { conflicts, content, isBack, isGone, isTheirs, kind },
}: Pick<
  React.ComponentProps<typeof ScreenCard>,
  "canEdit" | "onDelete" | "onTakeTheirs" | "view"
>) {
  const t = useExtracted();
  const untold = findUntold(readScreenBlocks({ content, kind }), conflicts);

  return (
    <>
      {(isTheirs || untold.length > 0) && canEdit && (
        <TheirChange onTake={() => onTakeTheirs(untold)} />
      )}
      {isBack && canEdit && (
        <div
          className="flex items-start justify-between gap-3 text-sm"
          data-their-change=""
          role="status"
        >
          <p className="min-w-0 pt-1.5">{t("Someone else changed this after you deleted it.")}</p>
          <Button className="shrink-0" onClick={onDelete} size="sm" variant="outline">
            {t({
              description: "Deletes a screen someone else changed meanwhile.",
              message: "Delete",
            })}
          </Button>
        </div>
      )}
      {isGone && (
        <p className="text-sm" role="status">
          {t("Someone else deleted this screen. It comes back if you publish.")}
        </p>
      )}
    </>
  );
}

/** One screen of a lesson: its words where a learner reads them, each one open to change. */
export function ScreenCard({
  answers,
  askFor,
  canEdit,
  children,
  language,
  lessonId,
  missing,
  name,
  onChange,
  onDelete,
  onDown,
  onTakeTheirs,
  onUp,
  refusals,
  view,
}: Pick<BlocksProps, "askFor" | "canEdit" | "language" | "missing"> & {
  answers: AnswersEdit;
  /** What the screen shows in place of its own words, such as the lesson's ideas. */
  children?: React.ReactNode;
  lessonId: string;
  name: string;
  onChange: (edit: ScreenEdit) => void;
  /** Shows what someone else changed on it meanwhile, in place of this person's. */
  onTakeTheirs: (paths: readonly string[][]) => void;
  onDelete: () => void;
  onDown?: () => void;
  onUp?: () => void;
  /** How many times Publish was refused, so each one shows what's missing. */
  refusals: number;
  view: ScreenView;
}) {
  const id = useId();
  const [isOpened, setIsOpened] = useState(false);
  const [isAnswering, setIsAnswering] = useState(false);
  const [isSourcing, setIsSourcing] = useState(false);
  const { content, conflicts, live } = view;
  const { absent, blocks } = readShownBlocks(view, isOpened);
  const isAltMissing = missing !== null && missing.kind !== "mark" && missing.path[0] === "image";
  const [picturing, setPicturing] = useStaysOpen(isAltMissing && refusals);

  return (
    <article
      aria-labelledby={id}
      className="relative flex scroll-mt-20 flex-col gap-4 rounded-2xl border p-5 leading-7 sm:p-7"
      id={view.key}
      lang={language}
    >
      <h2 className="sr-only" id={id}>
        {name}
      </h2>
      {canEdit && (
        <CardMenu
          missingLine={toMissingLine(absent)}
          name={name}
          onAddLine={() => setIsOpened(true)}
          onAnswers={() => setIsAnswering(true)}
          onChange={onChange}
          onDelete={onDelete}
          onDown={onDown}
          onPicture={() => setPicturing(true)}
          onSource={() => setIsSourcing(true)}
          onUp={onUp}
          view={view}
        />
      )}
      <div className="flex flex-col gap-4 *:first:pe-8">
        {children || (
          <ContentBlocks
            askFor={askFor}
            blocks={blocks}
            canEdit={canEdit}
            conflicts={conflicts}
            content={content}
            language={language}
            live={live?.content ?? null}
            marked={toMarked(view, onChange)}
            missing={missing}
            onEdit={(edit: Edit) => onChange((now) => ({ content: edit(now.content) }))}
            pictures={live?.optionPictures}
          />
        )}
      </div>
      {content.visual !== undefined && (
        <Suspense>
          <LessonVisual visual={live?.visual} />
        </Suspense>
      )}
      <ScreenPicture
        canEdit={canEdit && canHavePicture(view)}
        isMissing={isAltMissing}
        isOpen={picturing}
        lessonId={lessonId}
        onChange={onChange}
        onOpenChange={setPicturing}
        view={view}
      />
      <ScreenSource canEdit={canEdit} onOpen={() => setIsSourcing(true)} view={view} />
      {isSourcing && (
        <SourcePicker
          lessonId={lessonId}
          onChange={onChange}
          onClose={() => setIsSourcing(false)}
          view={view}
        />
      )}
      <SavedAnswers
        {...answers}
        drawings={view.hasNewWords ? undefined : live?.drawings}
        hasBuddy
        hidden={
          live && !view.hasNewWords ? { count: live.hiddenExplanations, placeId: live.id } : null
        }
        isOpened={isAnswering}
        isTyped={live?.isTyped ?? false}
        place={toScreenPlace(view)}
      />
      <TeammateNotes
        canEdit={canEdit}
        onDelete={onDelete}
        onTakeTheirs={onTakeTheirs}
        view={view}
      />
    </article>
  );
}
