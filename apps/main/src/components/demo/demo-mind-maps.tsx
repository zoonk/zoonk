"use client";

import { type MindMapsPage } from "@zoonk/learn/mind-maps/_utils/mind-maps-page";
import { MindMapsScreen } from "@zoonk/learn/mind-maps/mind-maps-screen";

const HREFS = { back: "#", page: "#", study: "#" };

const ACTIONS = {
  list: () => Promise.resolve(null),
  request: () => Promise.resolve({ status: "unavailable" as const }),
  requestAll: () => Promise.resolve(null),
  save: () => Promise.resolve(null),
};

/** A plan's Mind maps page, open on the lessons' maps: nothing here is saved or requested. */
export function DemoMindMaps({ mindMaps }: { mindMaps: MindMapsPage }) {
  return (
    <MindMapsScreen
      actions={ACTIONS}
      hrefs={HREFS}
      listed={false}
      mindMaps={mindMaps}
      subject={null}
      tab="lessons"
      tier="free"
      yours={{ href: () => "#", maker: null, maps: [] }}
    />
  );
}
