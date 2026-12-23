/**
 * The AI SDK, loaded from the API app and run from its folder, so AI Gateway signs in with the
 * Vercel login and no key is written down.
 */
import { createRequire } from "node:module";
import { join } from "node:path";

const API = join(import.meta.dirname, "../../../apps/api");

type Part =
  | { text: string; type: "text" }
  | { data: URL | Uint8Array; mediaType: string; type: "file" };

type Sdk = {
  generateSpeech: (options: {
    instructions?: string;
    maxRetries?: number;
    model: string;
    providerOptions?: Record<string, Record<string, boolean | number | string>>;
    text: string;
    voice?: string;
  }) => Promise<{ audio: { mediaType: string; uint8Array: Uint8Array } }>;
  generateText: (options: {
    messages: { content: Part[]; role: "user" }[];
    model: string;
  }) => Promise<{ text: string }>;
};

export function gateway(): Sdk {
  process.chdir(API);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The SDK is the API app's dependency, so its types aren't reachable from here.
  return createRequire(join(API, "package.json"))("ai") as Sdk;
}
