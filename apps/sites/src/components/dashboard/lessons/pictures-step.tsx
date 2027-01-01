import { type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { FirstPictures } from "@zoonk/editor/page-lesson/first-pictures";
import { useFilesOnPage } from "@zoonk/editor/page-lesson/use-files-on-page";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { DraftRows } from "./drafted/draft-rows";
import { OwnAIRow } from "./own-ai-row";

export function PicturesStep({
  busy,
  isFree,
  kind,
  onCode,
  onDrafted,
  onFiles,
}: {
  busy: boolean;
  isFree: boolean;
  kind: LessonKind;
  onCode: () => void;
  onDrafted: (step: "film" | "material") => void;
  onFiles: (files: File[]) => void;
}) {
  useFilesOnPage((files) => !busy && onFiles(files));

  return (
    <div className="flex flex-col gap-6">
      <FirstPictures busy={busy} kind={kind} onCode={onCode} onFiles={onFiles} />
      <ListGroup>
        {kind === "howTo" && (
          <DraftRows
            isFree={isFree}
            onFilm={() => onDrafted("film")}
            onMaterial={() => onDrafted("material")}
          />
        )}
        <OwnAIRow />
      </ListGroup>
    </div>
  );
}
