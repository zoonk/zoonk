import { createSharedImport } from "@zoonk/utils/shared-import";
import { type TodayClient } from "./today-client";

export const importToday = createSharedImport<{ TodayClient: typeof TodayClient }>();

export function preloadToday() {
  void importToday(() => import("./today-client")).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- A failed preload is forgotten. Opening Today loads it again and handles any error.
    () => null,
  );
}
