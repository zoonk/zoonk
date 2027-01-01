import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** A school nobody finished opening. Whoever runs it goes on where that stopped. */
export function NoYear({ canSetUp, schoolId }: { canSetUp: boolean; schoolId: string }) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          canSetUp && (
            <EnterLink href={`/setup/${schoolId}`} size="lg">
              {t("Set it up")}
            </EnterLink>
          )
        }
        picture={getKindPicture("plan")}
        title={t("Your school year isn’t set up yet")}
      />
    </CoverShelf>
  );
}
