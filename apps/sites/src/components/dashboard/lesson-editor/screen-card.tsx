"use client";

import { type SavedAnswer } from "@zoonk/core/brands/courses/get-brand-lesson";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { useExtracted } from "next-intl";
import { Suspense, useId, useState } from "react";
import { type BlocksProps, ContentBlocks } from "./content-blocks";
import { type Edit, readText } from "./content-paths";
import { type LessonDraft } from "./draft-schema";
import { type ScreenView } from "./draft-views";
import { type Block, isBlank } from "./layout";
import { SavedAnswers } from "./saved-answers";
import { readScreenBlocks } from "./screen-layout";
import { ScreenMenu } from "./screen-menu";
import { ScreenPicture } from "./screen-picture";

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

/**
 * An optional line the screen doesn't have, neither live nor in what this person wrote. A new screen
 * shows its title's place, and most questions need nothing said before them.
 */
function isAbsent(block: Block, live: JsonObject | null): boolean {
  if (block.kind !== "line" || !block.line.isOptional || !isBlank(block.line)) {
    return false;
  }

  return live ? readText(live, block.line.path).trim() === "" : block.line.hint === "context";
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
  onAnswer,
  onChange,
  onDelete,
  onDown,
  onUp,
  view,
}: Pick<BlocksProps, "askFor" | "canEdit" | "language" | "missing"> & {
  answers: LessonDraft["answers"];
  /** What the screen shows in place of its own words, such as the lesson's ideas. */
  children?: React.ReactNode;
  lessonId: string;
  name: string;
  onAnswer: (answer: SavedAnswer, text: string) => void;
  onChange: (change: Partial<Pick<ScreenView, "content" | "isDrawn" | "picture">>) => void;
  onDelete: () => void;
  onDown?: () => void;
  onUp?: () => void;
  view: ScreenView;
}) {
  const t = useExtracted();
  const id = useId();
  const [picturing, setPicturing] = useState(false);
  const [isOpened, setIsOpened] = useState(false);
  const { content, conflicts, isDrawn, isGone, live, picture } = view;
  const { absent, blocks } = readShownBlocks(view, isOpened);
  const hasDrawing = content.visual !== undefined || content.explore !== undefined;
  const isAltMissing = missing?.kind === "text" && missing.path[0] === "image";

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
        <div className="absolute inset-e-2 top-2 z-10 sm:inset-e-3 sm:top-3">
          <ScreenMenu
            hasPicture={picture !== null || isDrawn}
            missingLine={toMissingLine(absent)}
            name={name}
            onAddLine={() => setIsOpened(true)}
            onDelete={onDelete}
            onDown={onDown}
            onPicture={canHavePicture(view) ? () => setPicturing(true) : undefined}
            onTakeOff={
              hasDrawing ? () => onChange({ content: withoutDrawing(content) }) : undefined
            }
            onUp={onUp}
          />
        </div>
      )}
      <div className="flex flex-col gap-4 *:first:pe-8">
        {children || (
          <ContentBlocks
            askFor={askFor}
            blocks={blocks}
            canEdit={canEdit}
            conflicts={conflicts}
            language={language}
            live={live?.content ?? null}
            missing={missing}
            onEdit={(edit: Edit) => onChange({ content: edit(content) })}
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
      {live?.source && <p className="text-muted-foreground text-sm">{live.source}</p>}
      {!view.isChanged && live && (
        <SavedAnswers
          answers={live.savedAnswers}
          canEdit={canEdit}
          drafts={answers}
          language={language}
          onChange={onAnswer}
        />
      )}
      {isGone && (
        <p className="text-sm" role="status">
          {t("Someone else deleted this screen. It comes back if you publish.")}
        </p>
      )}
    </article>
  );
}
