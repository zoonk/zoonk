const SAVED_PATH = "stages:";

/** Written by the releases that save `stage_id`; the one before writes `stages:` and a hash. */
export const PATH_KEY = `${SAVED_PATH}2:`;

export function hasSavedPath(inputsKey: string | null): boolean {
  return inputsKey?.startsWith(SAVED_PATH) ?? false;
}

export function hasStageIds(inputsKey: string | null): boolean {
  return inputsKey?.startsWith(PATH_KEY) ?? false;
}
