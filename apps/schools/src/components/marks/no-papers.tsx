import { getGradesPath } from "@/lib/school-paths";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** Before a term is closed a card would have a name and nothing else: the way to the marks instead. */
export function NoPapers({ classId, label }: { classId: string; label: string }) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={getGradesPath({ classId })} size="lg">
            {label}
          </EnterLink>
        }
        picture={getKindPicture("papers")}
        title={t("Nothing to print yet")}
      />
    </CoverShelf>
  );
}
