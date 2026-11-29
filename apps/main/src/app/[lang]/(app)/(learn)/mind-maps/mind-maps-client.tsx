"use client";

import { useMindMapActions } from "@/lib/mind-maps/use-mind-map-actions";
import { type EntitlementTier } from "@zoonk/core/entitlements/contract";
import { readMindMapTab } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { type MindMapsPage } from "@zoonk/learn/mind-maps/_utils/mind-maps-page";
import { MindMapsScreen } from "@zoonk/learn/mind-maps/mind-maps-screen";
import { useSearchParams } from "next/navigation";

const HREFS = { back: "/plan", page: "/mind-maps", study: "/mind-maps/study" };

export function MindMapsClient({
  listed,
  mindMaps,
  tier,
}: {
  listed: boolean;
  mindMaps: MindMapsPage;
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
      tab={readMindMapTab(query.get("tab"))}
      tier={tier}
    />
  );
}
