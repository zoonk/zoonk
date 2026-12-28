"use server";

import { skipPageMission } from "@zoonk/core/people/mission/skip-page-mission";

/** False when it wasn't saved. */
export async function skipPageMissionAction(): Promise<boolean> {
  const { status } = await skipPageMission();
  return status === "ready";
}
