import { startOnce } from "../_shared/run-token";
import { getChapterMindMapToken } from "./chapter-mind-map-input";
import { chapterMindMapWorkflow } from "./chapter-mind-map-workflow";
import {
  getStandaloneMindMapToken,
  standaloneMindMapWorkflow,
} from "./standalone-mind-map-workflow";
import { listOwedMindMapRedrawsStep } from "./steps/chapter-mind-map-steps";
import { listOwedStandaloneMindMapRedrawsStep } from "./steps/standalone-mind-map-steps";

export async function startOwedMindMapRedraws(): Promise<void> {
  const [chapters, maps] = await Promise.all([
    listOwedMindMapRedrawsStep(),
    listOwedStandaloneMindMapRedrawsStep(),
  ]);

  await Promise.all([
    ...chapters.map((chapterId) =>
      startOnce(
        chapterMindMapWorkflow,
        [{ chapterId, redraw: true }],
        getChapterMindMapToken(chapterId),
      ),
    ),
    ...maps.map((mindMapId) =>
      startOnce(
        standaloneMindMapWorkflow,
        [{ mindMapId, redraw: true }],
        getStandaloneMindMapToken(mindMapId),
      ),
    ),
  ]);
}
