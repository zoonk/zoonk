const SAVED_PATH = "stages:";

/**
 * Written with every path. The number goes up when a release cuts or orders paths another way, so
 * the ones saved before it are worked out again.
 */
export const PATH_KEY = `${SAVED_PATH}3:`;

/** The rows are the plan's path, as this release builds it or as an earlier one did. */
export function hasSavedPath(inputsKey: string | null): boolean {
  return inputsKey?.startsWith(SAVED_PATH) ?? false;
}

/**
 * The path was saved as this release builds it. Until then reads show the path it becomes, and the
 * learner's next write saves it.
 */
export function hasCurrentPath(inputsKey: string | null): boolean {
  return inputsKey?.startsWith(PATH_KEY) ?? false;
}
