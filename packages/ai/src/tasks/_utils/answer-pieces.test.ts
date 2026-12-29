import { Output, streamText } from "ai";
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { pieceForEachObject, wholeAnswerAtOnce } from "./answer-pieces";

const schema = z.object({ skills: z.array(z.object({ name: z.string(), topics: z.string() })) });
const answer = { skills: ["Read", "Write", "Speak"].map((name) => ({ name, topics: "a {b} c" })) };

const usage = {
  inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 10, total: 10 },
  outputTokens: { reasoning: 0, text: 10, total: 10 },
};

/** The answer a letter at a time, through the real `streamText`. */
async function read(transform: typeof pieceForEachObject) {
  const generation = streamText({
    experimental_transform: transform,
    model: new MockLanguageModelV4({
      doStream: {
        stream: convertArrayToReadableStream([
          { id: "answer", type: "text-start" as const },
          ...Array.from(JSON.stringify(answer), (delta) => ({
            delta,
            id: "answer",
            type: "text-delta" as const,
          })),
          { id: "answer", type: "text-end" as const },
          {
            finishReason: { raw: "stop", unified: "stop" as const },
            type: "finish" as const,
            usage,
          },
        ]),
      },
    }),
    output: Output.object({ schema }),
    prompt: "Skills",
  });

  const partials = await Array.fromAsync(generation.partialOutputStream);
  return { output: await generation.output, partials };
}

describe("how a streamed answer is handed over", () => {
  it("gives each finished item as the next one starts, without a parse for every token", async () => {
    const { output, partials } = await read(pieceForEachObject);
    const finished = partials.map(({ skills = [] }) => skills.slice(0, -1));

    expect(output).toStrictEqual(answer);
    expect(finished).toContainEqual(answer.skills.slice(0, 1));
    expect(finished).toContainEqual(answer.skills.slice(0, 2));
    expect(partials.length).toBeLessThan(10);
  });

  it("parses an answer nobody reads early only once", async () => {
    const { output, partials } = await read(wholeAnswerAtOnce);

    expect(output).toStrictEqual(answer);
    expect(partials).toStrictEqual([answer]);
  });
});
