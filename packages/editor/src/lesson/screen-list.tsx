"use client";

import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { countAllowedScreens } from "@zoonk/core/content-fixes/handlers/lesson-screens/limits";
import { useExtracted } from "next-intl";
import { TheirChange } from "../changes/their-change";
import { AddScreen, ScreenKinds } from "./add-screen";
import { type LessonMissing, areIdeasChanged } from "./draft-checks";
import { type DraftIdea } from "./draft-schema";
import { type ScreenView, isOrderTheirs, showsIdeas, viewIdeas } from "./draft-views";
import { LessonIdeas } from "./lesson-ideas";
import { ScreenCard } from "./screen-card";
import { type useLessonDraft } from "./use-lesson-draft";
import { useAskFor, useScreenParts } from "./use-lesson-parts";

type ListProps = {
  canEdit: boolean;
  lesson: BrandLessonDetail;
  missing: LessonMissing | null;
  names: readonly string[];
  refusals: number;
  views: readonly ScreenView[];
  written: ReturnType<typeof useLessonDraft>;
};

function ListedScreen({
  canEdit,
  ideas,
  index,
  lesson,
  missing,
  names,
  parts,
  refusals,
  view,
  views,
  written,
}: ListProps & {
  ideas: { isTheirs: boolean; list: DraftIdea[] };
  index: number;
  parts: ReturnType<typeof useScreenParts>;
  view: ScreenView;
}) {
  const { language } = lesson;
  const askFor = useAskFor({ lesson, written });
  const isHere = missing !== null && "key" in missing && missing.key === view.key;

  return (
    <ScreenCard
      answers={{
        canEdit,
        draft: written.draft,
        language,
        missing: isHere && missing.kind === "answers" ? missing.answer : null,
        update: written.update,
      }}
      askFor={askFor.screen(view)}
      canEdit={canEdit}
      language={language}
      lessonId={lesson.id}
      missing={isHere && missing.kind === "screen" ? missing.missing : null}
      name={names[index] ?? ""}
      onChange={(edit) => parts.change(view, edit)}
      onDelete={() => parts.remove(view, index)}
      onDown={index < views.length - 1 ? () => parts.move(view, 1) : undefined}
      onTakeTheirs={(paths) => parts.takeTheirs(view, paths)}
      onUp={index > 0 ? () => parts.move(view, -1) : undefined}
      refusals={refusals}
      view={view}
    >
      {showsIdeas(view, ideas.list.length) && (
        <LessonIdeas
          canEdit={canEdit}
          isChanged={areIdeasChanged(written.draft, lesson.ideas)}
          isTheirs={ideas.isTheirs}
          language={language}
          list={ideas.list}
          missing={isHere && missing.kind === "ideas" ? missing.missing : null}
          onChange={parts.writeIdeas}
          onTakeTheirs={parts.takeTheirIdeas}
          saved={lesson.ideas}
        />
      )}
    </ScreenCard>
  );
}

/** A lesson's screens one under the other, with a place to add one between any two. */
export function ScreenList(props: ListProps) {
  const t = useExtracted();
  const { canEdit, lesson, missing, views, written } = props;
  const parts = useScreenParts({ lesson, written });
  const ideas = viewIdeas({ draft: written.draft, ideas: lesson.ideas });
  // A lesson as long as it gets takes no more screens until one goes.
  const isFull = views.length >= countAllowedScreens(lesson.screens.length);
  const hasRecap = views.some((view) => view.kind === "summary");

  if (views.length === 0) {
    return canEdit && <ScreenKinds hasRecap={false} onPick={(screen) => parts.add(screen, 0)} />;
  }

  return (
    <div className="flex min-w-0 flex-col">
      {canEdit && isOrderTheirs({ draft: written.draft, screens: lesson.screens }) && (
        <div className="mb-5">
          <TheirChange
            onTake={parts.takeTheirOrder}
            told={t("Someone else moved these screens too.")}
          />
        </div>
      )}
      {views.map((view, index) => (
        <div className="contents" key={view.key}>
          {index > 0 && (!canEdit || isFull) && <div className="h-5" />}
          {index > 0 && canEdit && !isFull && (
            <AddScreen hasRecap={hasRecap} onAdd={(screen) => parts.add(screen, index)} />
          )}
          <ListedScreen {...props} ideas={ideas} index={index} parts={parts} view={view} />
        </div>
      ))}
      {canEdit && isFull && (
        <p className="text-muted-foreground mt-5 text-sm">
          {t(
            "That’s {count, number} screens, as many as a lesson holds. Start another lesson for the rest.",
            { count: views.length },
          )}
        </p>
      )}
      {canEdit && !isFull && (
        <AddScreen hasRecap={hasRecap} isLast onAdd={(screen) => parts.add(screen, views.length)} />
      )}
      {missing?.kind === "question" && (
        <p className="text-destructive-text mt-4 text-sm" data-missing="" role="alert">
          {t("Add a question or something to do, so people learn by trying.")}
        </p>
      )}
    </div>
  );
}
