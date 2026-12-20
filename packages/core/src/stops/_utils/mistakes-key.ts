const MISTAKES_KEY_PREFIX = "mistakes:";

/** `stage` is the stage's id on the path, which stays when stages before it are cut. */
export function getMistakesKey(stage: number): string {
  return `${MISTAKES_KEY_PREFIX}${stage}`;
}

/** The stage a mistakes stop's key was made for, or null for any other stop's key. */
export function readMistakesKeyStage(key: string): number | null {
  const stage = key.slice(MISTAKES_KEY_PREFIX.length);
  return key.startsWith(MISTAKES_KEY_PREFIX) && /^\d{1,4}$/u.test(stage) ? Number(stage) : null;
}
