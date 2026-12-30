const SAVED_PATH = "stages:";

/** Written with a path cut into short stages; the release before writes `stages:` and a hash. */
export const PATH_KEY = `${SAVED_PATH}2:`;

/** The rows are the plan's path, in this release's stages or in the longer ones of the one before. */
export function hasSavedPath(inputsKey: string | null): boolean {
  return inputsKey?.startsWith(SAVED_PATH) ?? false;
}

/**
 * The path was saved in short stages. Until then reads show the path it becomes, and the learner's
 * next write saves it.
 */
export function hasShortStages(inputsKey: string | null): boolean {
  return inputsKey?.startsWith(PATH_KEY) ?? false;
}
