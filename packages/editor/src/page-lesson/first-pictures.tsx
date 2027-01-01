import { type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { useExtracted } from "next-intl";
import { PicturePlace } from "./pick-picture";

export function FirstPictures({
  busy,
  kind,
  onFiles,
}: {
  busy?: boolean;
  kind: LessonKind;
  onFiles: (files: File[]) => void;
}) {
  const t = useExtracted();

  return (
    <PicturePlace
      busy={busy}
      multiple
      onFiles={onFiles}
      title={t("Add photos, screenshots or clips")}
    >
      {kind === "howTo"
        ? t("First the result, then what isn’t obvious")
        : t("In the order you’d tell it")}
    </PicturePlace>
  );
}
