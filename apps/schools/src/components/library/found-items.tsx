import { getItemPath } from "@/lib/school-paths";
import { type FoundItem } from "@zoonk/core/schools/library/find-in-library";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { getKindPicture } from "../look/kind-stickers";

const openItem = (itemId: string): string => getItemPath({ itemId });

/** Topics that were found, each with the classes it can go to, or its grade where they're of several. */
export function FoundItems({
  gradeNames,
  hrefOf = openItem,
  items,
}: {
  /** By grade key, for results of more than one. */
  gradeNames: Record<string, string>;
  /** Where each one opens. */
  hrefOf?: (itemId: string) => string;
  items: readonly FoundItem[];
}) {
  return (
    <PictureCards>
      {items.map(({ classes, gradeKey, id, isWritten, picture, title }) => {
        const names = [...new Set(classes.map(({ className }) => className))];

        return (
          <PictureCard
            key={id}
            open={{ href: hrefOf(id) }}
            picture={picture ?? getKindPicture("lesson")}
            state={isWritten ? "ready" : "waiting"}
            title={title}
          >
            {names.join(" · ") || (gradeKey && gradeNames[gradeKey])}
          </PictureCard>
        );
      })}
    </PictureCards>
  );
}
