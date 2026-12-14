export function getChapterMindMapToken(chapterId: string): string {
  return `mind-map:${chapterId}`;
}

/** Every request for one map joins this run, so a map is drawn once however many ask at once. */
export function getStandaloneMindMapToken(mindMapId: string): string {
  return `standalone-mind-map:${mindMapId}`;
}

export function getMindMapRequestToken(learnerMapId: string): string {
  return `mind-map-request:${learnerMapId}`;
}
