import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** Before the first class: the way to make it, or for a teacher that the school hasn't yet. */
export function NoClasses({ canAdd }: { canAdd: boolean }) {
  const t = useExtracted();

  return (
    <CoverShelf>
      {canAdd ? (
        <SchoolCover
          actions={
            <EnterLink href="/classes/new" size="lg">
              {t("New class")}
            </EnterLink>
          }
          picture={getKindPicture("school")}
          title={t("Make your first class")}
        />
      ) : (
        <SchoolCover
          ground="unwritten"
          picture={getKindPicture("nothing")}
          title={t("You don’t have a class yet")}
        />
      )}
    </CoverShelf>
  );
}
