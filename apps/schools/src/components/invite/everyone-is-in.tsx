import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

export function EveryoneIsIn() {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        ground="calm"
        picture={getKindPicture("nothing")}
        title={t("Everyone here can already log in.")}
      />
    </CoverShelf>
  );
}
