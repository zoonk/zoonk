import { type MissionDetail, type MissionKind, type MissionOpens } from "./missions/catalog";

type MissionStatus = "done" | "todo";

export type Mission = {
  done: number;
  kind: MissionKind;
  status: MissionStatus;
  total: number;
  opens?: MissionOpens;
  detail?: MissionDetail;
  firstStep?: boolean;
  /** Estimated remaining minutes; absent after completion. */
  minutes?: number;
  waitReason?: "challenge" | "lessons";
};

export function countDoneMissions(missions: readonly Pick<Mission, "status">[]): number {
  return missions.filter((mission) => mission.status === "done").length;
}

export function countMissions(
  missions: readonly Pick<Mission, "status">[],
): { done: number; total: number } | null {
  return missions.length > 0 ? { done: countDoneMissions(missions), total: missions.length } : null;
}
