"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { ClaimRoom } from "./claim-room";
import { HomeRoom } from "./home-room";

/**
 * What a page's first HTML shows while it's read whose site this is. The company's page and its claim
 * open from another site or from signing in, where nothing could be loaded ahead, so they show their
 * own shape. Next.js draws it for each route as it builds.
 */
export function FirstShape() {
  const segment = useSelectedLayoutSegment();

  if (segment === "claim") {
    return <ClaimRoom />;
  }

  return segment === null || segment === "start" ? <HomeRoom /> : null;
}
