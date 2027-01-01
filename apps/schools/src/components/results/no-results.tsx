import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useExtracted } from "next-intl";

/** Before anybody answered anything: what fills this page is a class's work or a test. */
export function NoResults() {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        line={t({
          description: "Under “No results yet”, in a school that just began: where they come from.",
          message: "They come from classes’ work and tests",
        })}
        picture={getKindPicture("grades")}
        title={t({ description: "A school has no results to show.", message: "No results yet" })}
      />
    </CoverShelf>
  );
}
