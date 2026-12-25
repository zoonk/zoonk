"use client";

import { MapMaker } from "@/components/tools/map-maker";
import { type EntitlementTier } from "@zoonk/core/entitlements/contract";
import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { type MindMapsPage } from "@zoonk/learn/mind-maps/_utils/mind-maps-page";
import { readMindMapsPageTab } from "@zoonk/learn/mind-maps/_utils/mind-maps-tabs";
import { MindMapsScreen } from "@zoonk/learn/mind-maps/mind-maps-screen";
import { OwnMindMapsScreen } from "@zoonk/learn/mind-maps/own-mind-maps-list";
import { useMindMapActions } from "@zoonk/learner-web/lib/mind-maps/use-mind-map-actions";
import { useSearchParams } from "next/navigation";

const HREFS = { back: "/plan", page: "/mind-maps", study: "/mind-maps/study" };

function ownMapHref(id: string) {
  return `/mind-maps/${id}`;
}

/** The page of a learner with no goal of chapters: the maps they made, or the maker for a first. */
export function OwnMindMapsClient({ listed, maps }: { listed: boolean; maps: OwnMindMapView[] }) {
  return (
    <OwnMindMapsScreen
      back={HREFS.back}
      href={ownMapHref}
      listed={listed}
      maker={<MapMaker />}
      maps={maps}
    />
  );
}

export function MindMapsClient({
  listed,
  mindMaps,
  own,
  tier,
}: {
  listed: boolean;
  mindMaps: MindMapsPage;
  own: OwnMindMapView[];
  tier: EntitlementTier;
}) {
  const actions = useMindMapActions(mindMaps.goal.id);
  const query = useSearchParams();

  return (
    <MindMapsScreen
      actions={actions}
      hrefs={HREFS}
      listed={listed}
      mindMaps={mindMaps}
      subject={query.get("subject")}
      tab={readMindMapsPageTab(query.get("tab"))}
      tier={tier}
      yours={{ href: ownMapHref, maker: <MapMaker />, maps: own }}
    />
  );
}
