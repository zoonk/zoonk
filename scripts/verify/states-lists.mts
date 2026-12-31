/** Links are only hovered and held, so a plan of a thousand rows shows no more than its first ones. */
export const LIST_LINKS = 12;

/** The marks of every list's links after its first `limit`. Sent to the page (`probe.mts`). */
export function linksPastListStart(limit: number): string[] {
  const seen = new Map<Element, number>();

  return [...document.querySelectorAll<HTMLElement>("a[href][data-zoonk-act]")]
    .filter((link) => {
      const list = link.closest("ol, ul, [data-list]");

      if (!list) {
        return false;
      }

      const count = (seen.get(list) ?? 0) + 1;
      seen.set(list, count);
      return count > limit;
    })
    .flatMap((link) => link.dataset.zoonkAct ?? []);
}
