import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { LinkIcon, VideoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDraftPrice } from "./draft-price";

/** Two ways to a draft our AI makes from what the company already has, each with its price. */
export function DraftRows({
  isFree,
  onFilm,
  onPage,
}: {
  isFree: boolean;
  onFilm: () => void;
  onPage: () => void;
}) {
  const t = useExtracted();
  const film = useDraftPrice({ cents: BRAND_PRICES.draftFromRecordingAi, isFree });
  const page = useDraftPrice({ cents: BRAND_PRICES.draftFromPageAi, isFree });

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
      <ListRowButton onClick={onPage}>
        <ListRowIcon>
          <LinkIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Use a help page")}</ListRowTitle>
          <ListRowDescription>
            {t({
              description:
                "A help page the company already has. {price} is an estimate, such as “About $0.05”, or “Free”.",
              message: "Its pictures and steps become a draft · {price}",
              values: { price: page },
            })}
          </ListRowDescription>
        </ListRowContent>
      </ListRowButton>
    </>
  );
}
