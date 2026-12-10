import "server-only";
import { reportFailure } from "@zoonk/utils/logger";

/**
 * Main's own screens build what its Server Actions parse, so input an action refuses is a mismatch
 * between a screen and its contract to hear about, such as a field that lets a learner type more
 * than saving takes. One issue per action, so a newly refused action opens its own.
 */
export function logRefusedInput(action: string, error?: Error): void {
  reportFailure("Refused what its screen sent", { error, key: action });
}
