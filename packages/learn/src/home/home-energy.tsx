"use client";

import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useFormatShare } from "../_utils/percent";
import { useHome } from "./home-context";

const PERCENT = 100;

/** In the aside it reaches into the gap after it, so the row's words start where the missions' do. */
const BATTERY_CLASS = { aside: "-me-1 w-5", list: "w-6" };

export function HomeEnergy({ full = false }: { full?: boolean }) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const { actions, buddy } = useHome();
  const energy = buddy?.energy ?? null;

  if (energy === null || !actions.energyHref) {
    return null;
  }

  const row = (
    <ListRowLink href={actions.energyHref}>
      <ListRowLeading>
        <EnergyBattery
          className={full ? BATTERY_CLASS.aside : BATTERY_CLASS.list}
          share={energy / PERCENT}
        />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{t("Energy")}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{formatShare(energy / PERCENT)}</ListRowTrailing>
      </ListRowBody>
    </ListRowLink>
  );

  return full ? <ListGroup>{row}</ListGroup> : row;
}
