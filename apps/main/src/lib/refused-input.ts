import "server-only";
import { logError } from "@zoonk/utils/logger";

/**
 * Main's own screens build what its Server Actions parse, so input an action refuses is a mismatch
 * between a screen and its contract to hear about, such as a field that lets a learner type more
 * than saving takes.
 */
export function logRefusedInput(action: string, error?: Error): void {
  logError(`[${action}] Refused what its screen sent:`, error ?? "an invalid id");
}
