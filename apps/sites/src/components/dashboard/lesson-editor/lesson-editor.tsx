"use client";

import { publishLessonAction } from "@/lib/dashboard/change-actions";
import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePublish } from "../use-publish";
import { LessonHistory } from "./lesson-history";
import { ScreenCard, type ScreenDraft, toLineKey } from "./screen-card";

const NO_DRAFT: ScreenDraft = {};

type Drafts = Readonly<Record<string, ScreenDraft>>;

/** Only the lines that read differently now, each with what the person saw there. */
function listEdits(screens: BrandLessonDetail["screens"], drafts: Drafts) {
  return screens.flatMap((screen) =>
    screen.texts.flatMap((line) => {
      const text = drafts[screen.id]?.[toLineKey(line)]?.trim();

      return text && text !== line.text
        ? [{ path: line.path, screenId: screen.id, text, was: line.text }]
        : [];
    }),
  );
}

function ScreenLinks({ screens }: Pick<BrandLessonDetail, "screens">) {
  const t = useExtracted();

  return (
    <nav aria-label={t("Screens")} className="sticky top-20 hidden lg:block">
      <ol className="flex flex-col">
        {screens.map((screen, index) => (
          <li key={screen.id}>
            <a
              className="hover:bg-muted focus-visible:ring-ring/50 flex gap-3 rounded-lg px-2.5 py-2 text-sm outline-none focus-visible:ring-[3px]"
              href={`#${screen.id}`}
            >
              <span className="text-muted-foreground w-4 shrink-0 font-mono text-xs leading-5 tabular-nums">
                {index + 1}
              </span>
              <span className="truncate">{withoutBold(screen.texts[0]?.text ?? "")}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * A lesson as learners read it, whole on one page. Picking a line types over it, and publishing
 * puts every change live together.
 */
export function LessonEditor({ canEdit, lesson }: { canEdit: boolean; lesson: BrandLessonDetail }) {
  const t = useExtracted();
  const [drafts, setDrafts] = useState<Drafts>({});
  const { preparing, publish, publishing } = usePublish();
  const screens = lesson.screens.filter((screen) => screen.texts.length > 0 || screen.picture);
  const edits = listEdits(screens, drafts);

  return (
    <>
      <div className="grid items-start gap-8 lg:grid-cols-[13rem_minmax(0,38rem)]">
        <ScreenLinks screens={screens} />
        <div className="flex min-w-0 flex-col gap-5">
          {screens.map((screen) => (
            <ScreenCard
              canEdit={canEdit && !publishing}
              draft={drafts[screen.id] ?? NO_DRAFT}
              key={screen.id}
              language={lesson.language}
              lessonId={lesson.id}
              onChange={(line, text) =>
                setDrafts((current) => ({
                  ...current,
                  [screen.id]: { ...current[screen.id], [toLineKey(line)]: text },
                }))
              }
              screen={screen}
            />
          ))}
          <LessonHistory canUndo={canEdit} history={lesson.history} />
        </div>
      </div>
      {canEdit && (
        <BottomBar note={preparing && t("Making the new pictures and audio. It takes a minute.")}>
          <BottomBarActions>
            {edits.length > 0 && !publishing && (
              <Button onClick={() => setDrafts({})} size="xl" variant="outline">
                {t({ description: "Throws away edits that aren't live yet.", message: "Discard" })}
              </Button>
            )}
            <EnterButton
              busy={publishing}
              disabled={edits.length === 0}
              onClick={() =>
                publish({
                  message: t("The lesson is updated"),
                  onPublished: () => setDrafts({}),
                  save: () => publishLessonAction({ edits, lessonId: lesson.id }),
                })
              }
            >
              {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
