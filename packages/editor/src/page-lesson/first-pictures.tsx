import { type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { Button } from "@zoonk/ui/components/button";
import { SquareTerminalIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PicturePlace } from "./pick-picture";

export function FirstPictures({
  busy,
  kind,
  onCode,
  onFiles,
}: {
  busy?: boolean;
  kind: LessonKind;
  /** Starts with what a product that is code prints. */
  onCode?: () => void;
  onFiles: (files: File[]) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-center gap-3">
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
      {onCode && (
        <Button icon={<SquareTerminalIcon aria-hidden="true" />} onClick={onCode} variant="ghost">
          {t({
            description:
              "Starts a lesson about a product that is code with what it prints, instead of a picture.",
            message: "Start with what it prints",
          })}
        </Button>
      )}
    </div>
  );
}
