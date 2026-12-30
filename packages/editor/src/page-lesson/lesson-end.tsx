"use client";

import { useExtracted } from "next-intl";
import { EndPicture } from "./end-picture";
import { EndScreen } from "./end-screen";
import { type useDraftPublish } from "./use-draft-publish";
import { type LessonPictures } from "./use-pictures";
import { useTell } from "./use-problems";
import { type WrittenDraft } from "./use-saved-draft";

/** What the lesson leads to, under the screen it leads there from. */
export function LessonEnd({
  pictures,
  publish: { isAsked, problems },
  written: { draft, edit, theirsAt },
}: {
  pictures: LessonPictures;
  publish: Pick<ReturnType<typeof useDraftPublish>, "isAsked" | "problems">;
  written: Pick<WrittenDraft, "draft" | "edit" | "theirsAt">;
}) {
  const t = useExtracted();

  const last = draft.screens.at(-1);

  return (
    <div className="max-w-column flex w-full flex-col gap-5">
      <h2 className="text-section">{t("Where does it lead?")}</h2>
      {last?.type === "picture" && (
        <EndPicture
          frame={last.frame}
          label={draft.action.label}
          picture={pictures.at(last.id, last.pictureId).picture}
        />
      )}
      <EndScreen
        action={draft.action}
        onChange={(action) => edit({ action })}
        tell={useTell({ asked: isAsked, problems, screenId: null })}
        theirsAt={theirsAt}
      />
    </div>
  );
}
