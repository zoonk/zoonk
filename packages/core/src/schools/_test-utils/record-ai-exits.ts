import { type AiExit, watchAiExits } from "@zoonk/ai/ai-lock";
import { beforeEach } from "vitest";

/** What reached a way out to a model in the test that's running, refused or not. Called once in a `describe`. */
export function recordAiExits(): AiExit[] {
  const exits: AiExit[] = [];

  beforeEach(() => {
    exits.length = 0;
    return watchAiExits((exit) => exits.push(exit));
  });

  return exits;
}
