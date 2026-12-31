import { type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PicturePlace } from "@zoonk/editor/page-lesson/pick-picture";
import { useFilesOnPage } from "@zoonk/editor/page-lesson/use-files-on-page";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { DraftRows } from "./drafted/draft-rows";
import { OwnAIRow } from "./own-ai-row";

/** Where a lesson's pictures come from: this device, or a draft our AI or their own makes. */
export function PicturesStep({
  busy,
  isFree,
  kind,
  onDrafted,
  onFiles,
}: {
  busy: boolean;
  isFree: boolean;
  kind: LessonKind;
  onDrafted: (step: "film" | "page") => void;
  onFiles: (files: File[]) => void;
}) {
  const t = useExtracted();
  useFilesOnPage((files) => !busy && onFiles(files));

  return (
    <div className="flex flex-col gap-6">
      <PicturePlace
        busy={busy}
        multiple
        onFiles={onFiles}
        title={t("Add photos, screenshots or clips")}
      >
        {kind === "howTo"
          ? t("First what they’ll have at the end. Then only what people wouldn’t guess.")
          : t("In the order you’d tell it")}
      </PicturePlace>
      <ListGroup>
        {kind === "howTo" && (
          <DraftRows
            isFree={isFree}
            onFilm={() => onDrafted("film")}
            onPage={() => onDrafted("page")}
          />
        )}
        <OwnAIRow />
      </ListGroup>
    </div>
  );
}
