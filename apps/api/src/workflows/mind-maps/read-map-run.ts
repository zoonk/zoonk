import { type MapRun } from "@zoonk/core/mind-maps/map-run";
import { findActiveRun } from "../_shared/find-active-run";
import {
  getChapterMindMapToken,
  getMindMapRequestToken,
  getStandaloneMindMapToken,
} from "./map-tokens";

const tokenFor = {
  chapter: getChapterMindMapToken,
  request: getMindMapRequestToken,
  standalone: getStandaloneMindMapToken,
};

export function findActiveMapRun({ id, kind, releaseEnded, runId }: MapRun) {
  return findActiveRun({ releaseEnded, runId, token: tokenFor[kind](id) });
}
