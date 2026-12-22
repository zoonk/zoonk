"use client";

import { logWarning } from "@zoonk/utils/logger";
import { useEffect } from "react";
import { firstOpenAction } from "./first-open-action";

/**
 * Draws nothing. The browser says the private link was opened, since a chat app's link preview or a
 * mail scanner fetches the page too.
 */
export function RecordFirstOpen() {
  useEffect(() => {
    firstOpenAction().catch((error: unknown) => {
      logWarning("The first open wasn't recorded:", error);
    });
  }, []);

  return null;
}
