import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PaperclipIcon, VideoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDraftPrice } from "./draft-price";

export function DraftRows({
  isFree,
  onFilm,
  onMaterial,
}: {
  isFree: boolean;
  onFilm: () => void;
  onMaterial: () => void;
}) {
  const t = useExtracted();
  const film = useDraftPrice({ cents: BRAND_PRICES.draftFromRecordingAi, isFree });
  const material = useDraftPrice({ cents: BRAND_PRICES.draftFromMaterialAi, isFree });

  return (
    <>
      <ListRowButton onClick={onFilm}>
        <ListRowIcon>
          <VideoIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Film it once")}</ListRowTitle>
          <ListRowDescription>
            {t({
              description: "{price} is an estimate, such as “About $0.10”, or “Free”.",
              message: "We cut your video into steps · {price}",
              values: { price: film },
            })}
          </ListRowDescription>
        </ListRowContent>
      </ListRowButton>
      <ListRowButton onClick={onMaterial}>
        <ListRowIcon>
          <PaperclipIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Use what you have")}</ListRowTitle>
          <ListRowDescription>
            {t({
              description:
                "Under “Use what you have”: what a company can have a lesson written from. {price} is an estimate, such as “About $0.10”, or “Free”.",
              message: "Links, files and pictures become a draft · {price}",
              values: { price: material },
            })}
          </ListRowDescription>
        </ListRowContent>
      </ListRowButton>
    </>
  );
}
