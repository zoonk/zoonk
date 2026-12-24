import { Script } from "node:vm";
import { z } from "zod";
import { acceptedSamples as testSamples } from "./regex-examples.browser";

const REGEX_TIME_LIMIT_MS = 50;

const samplesScript = new Script("JSON.stringify(testSamples(new RegExp(source, flags), samples))");

const acceptedSchema = z.array(z.boolean());

/** Whether a pattern accepts each sample, or null when it takes too long: a server runs it on every read. */
export function acceptedSamples(regex: RegExp, samples: readonly string[]): boolean[] | null {
  try {
    const accepted: unknown = samplesScript.runInNewContext(
      { flags: regex.flags, samples, source: regex.source, testSamples },
      { timeout: REGEX_TIME_LIMIT_MS },
    );

    return acceptedSchema.parse(JSON.parse(String(accepted)));
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ERR_SCRIPT_EXECUTION_TIMEOUT"
    ) {
      return null;
    }

    throw error;
  }
}
