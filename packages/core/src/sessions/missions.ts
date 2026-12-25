import { type z } from "zod";
import { type missionSchema } from "./mission-contract";

export type Mission = z.infer<typeof missionSchema>;

export function countDoneMissions(missions: readonly Pick<Mission, "status">[]): number {
  return missions.filter((mission) => mission.status === "done").length;
}

export function countMissions(
  missions: readonly Pick<Mission, "status">[],
): { done: number; total: number } | null {
  return missions.length > 0 ? { done: countDoneMissions(missions), total: missions.length } : null;
}
