import { createSharedImport } from "@zoonk/utils/shared-import";
import { type HomeClient } from "./home-client";

export const importHome = createSharedImport<{ HomeClient: typeof HomeClient }>();

export function preloadHome() {
  void importHome(() => import("./home-client")).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- A failed preload is forgotten. Opening Learn loads it again and handles any error.
    () => null,
  );
}
