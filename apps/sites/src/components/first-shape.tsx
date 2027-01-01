"use client";

import { CompanyLessonSkeleton } from "@zoonk/learner-web/company/company-lesson-skeleton";
import { useSelectedLayoutSegments } from "next/navigation";
import { ClaimRoom } from "./claim-room";
import { CompanyLook } from "./company-look";
import { HomeRoom } from "./home-room";

const HOME_SEGMENTS = new Set([undefined, "start", "topics"]);

/**
 * What a page's first HTML shows while it's read whose site this is. The company's page, its lessons and its claim
 * open from another site or from signing in, where nothing could be loaded ahead, so they show their
 * own shape. Next.js draws it for each route as it builds.
 */
export function FirstShape() {
  const segment = useSelectedLayoutSegments().find((name) => !name.startsWith("("));

  if (segment === "claim") {
    return <ClaimRoom />;
  }

  if (segment === "lessons") {
    return (
      <CompanyLook>
        <CompanyLessonSkeleton />
      </CompanyLook>
    );
  }

  return HOME_SEGMENTS.has(segment) ? <HomeRoom /> : null;
}
