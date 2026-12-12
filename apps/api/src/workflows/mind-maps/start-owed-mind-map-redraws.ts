import { startOnce } from "../_shared/run-token";
import { chapterMindMapWorkflow } from "./chapter-mind-map-workflow";
import { getChapterMindMapToken, getStandaloneMindMapToken } from "./map-tokens";
import { standaloneMindMapWorkflow } from "./standalone-mind-map-workflow";
import { listOwedMindMapRedrawsStep, releaseEndedMapsStep } from "./steps/chapter-mind-map-steps";
import { listOwedStandaloneMindMapRedrawsStep } from "./steps/standalone-mind-map-steps";

export async function startOwedMindMapRedraws(): Promise<void> {
  const [chapters, maps] = await Promise.all([
    listOwedMindMapRedrawsStep(),
    listOwedStandaloneMindMapRedrawsStep(),
    releaseEndedMapsStep(),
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
