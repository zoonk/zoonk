const CORE_SHARE = 1 / 3;

export function getCoreLessons(lessons: number): number {
  return Math.max(1, Math.ceil(lessons * CORE_SHARE));
}
