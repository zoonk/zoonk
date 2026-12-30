import { type DraftPicture } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { placePicture } from "@zoonk/player/lesson/_utils/picture-place";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { useExtracted } from "next-intl";
import { WHOLE } from "./areas";

/** The lesson's last screen in small, with the button as someone names it. */
export function EndPicture({
  frame,
  label,
  picture,
}: {
  frame: PictureArea | null;
  label: string;
  picture: DraftPicture | null;
}) {
  const t = useExtracted();

  if (!picture) {
    return null;
  }

  const shown = frame ?? WHOLE;

  const style: CSSPropertiesWithVariables = {
    "--picture-ratio": (picture.width * shown.width) / (picture.height * shown.height),
  };

  return (
    <div
      aria-hidden="true"
      className="bg-muted/50 flex flex-col items-center gap-3 rounded-xl p-4 [--picture-max-h:clamp(8rem,24dvh,16rem)]"
      style={style}
    >
      <div className="bg-background relative aspect-(--picture-ratio) w-[min(100%,calc(var(--picture-max-h)*var(--picture-ratio)))] overflow-hidden rounded-lg border">
        {/* oxlint-disable-next-line next/no-img-element -- A private picture, or one still on this device. */}
        <img alt="" className="absolute max-w-none" src={picture.url} style={placePicture(shown)} />
      </div>
      <span className="bg-primary text-primary-foreground flex min-h-9 min-w-44 items-center justify-center rounded-lg px-5 text-center text-sm font-medium">
        {label ||
          t({
            description: "Over the words of the button a lesson ends with.",
            id: "lessonButton",
            message: "Button",
          })}
      </span>
    </div>
  );
}
