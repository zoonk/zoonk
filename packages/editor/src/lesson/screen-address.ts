import { useSearchParams } from "next/navigation";

const SCREEN_PARAM = "screen";
/** The last one, which is no screen of the lesson's rows. */
const MAP_SCREEN = "map";

export function toScreenPath(path: string, stepId: string | null): string {
  return `${path}?${SCREEN_PARAM}=${stepId ?? MAP_SCREEN}`;
}

/** The screen somebody came to change, by its id. */
export function useAskedScreen(): string | null {
  return useSearchParams().get(SCREEN_PARAM);
}

/** Where an editor that shows one at a time opens: the first when none was asked for, or it's gone. */
export function findAskedPlace(asked: string | null, screens: readonly { id: string }[]): number {
  return asked === MAP_SCREEN
    ? screens.length
    : Math.max(
        0,
        screens.findIndex(({ id }) => id === asked),
      );
}
