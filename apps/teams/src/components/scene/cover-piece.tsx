import { CourseArt } from "@zoonk/learn/_components/course-cover";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { type Placed } from "@zoonk/ui/components/poster";
import { type ComponentProps, type ReactNode } from "react";
import { Lying } from "./lying";

/** A course as its cover, as large as the poster wants it, with at most one thing under its name. */
export function CoverPiece({
  art,
  children,
  chip,
  ground = "learn",
  isDraft,
  picture,
  title,
  ...placed
}: Placed &
  Pick<ComponentProps<typeof CourseArt>, "art" | "ground" | "isDraft"> & {
    children?: ReactNode;
    /** In its first corner, such as "Draft". */
    chip?: ReactNode;
    picture?: StickerName;
    title?: string;
  }) {
  return (
    <Lying className="teams-cover" {...placed}>
      <CourseArt
        art={art}
        ground={ground}
        isDraft={isDraft}
        loading="lazy"
        picture={picture ? getSticker(picture) : null}
      >
        {chip}
      </CourseArt>
      {title && (
        <div>
          <b>{title}</b>
          {children && <p>{children}</p>}
        </div>
      )}
    </Lying>
  );
}
