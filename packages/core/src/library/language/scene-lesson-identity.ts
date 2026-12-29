/** A language chapter's last lesson, which plays its whole situation and teaches nothing new. */
const SCENE_IDENTITY_PREFIX = "scene:";

/** By its chapter, so a scene is never matched to another chapter's by its words. */
export function getSceneKey(chapterId: string): string {
  return `${SCENE_IDENTITY_PREFIX}${chapterId}`;
}

export function isSceneLesson({ identityKey }: { identityKey: string }): boolean {
  return identityKey.includes(SCENE_IDENTITY_PREFIX);
}
