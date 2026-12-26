import { type AiExit, watchAiExits } from "@zoonk/ai/ai-lock";
import { expect } from "vitest";

/**
 * `beforeEach(forbidAi)` fails each test whose code reaches a way out to a model, refused or not. Don't mock
 * a task beside it: a mocked task has no way out to reach.
 */
export function forbidAi(): () => void {
  const exits: AiExit[] = [];
  const stop = watchAiExits((exit) => exits.push(exit));

  return () => {
    stop();

    expect(exits).toStrictEqual([]);
  };
}
