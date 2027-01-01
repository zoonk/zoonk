import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** No plan to show, and where the first one is made. */
export function NothingPlanned({ children, href }: { children: React.ReactNode; href: string }) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={href} size="lg">
            {children}
          </EnterLink>
        }
        picture={getKindPicture("plan")}
        title={t("Nothing planned yet")}
      />
    </CoverShelf>
  );
}
