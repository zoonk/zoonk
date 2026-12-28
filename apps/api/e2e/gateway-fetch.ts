import { appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
// By path: the package name resolves to this file in E2E builds.
import { blockTestGatewayFetch as failGatewayCall } from "../../../packages/ai/src/_utils/block-test-gateway-fetch";
import { holdInsideRuns } from "../src/lib/model-call-hold";
import { answerForBrands } from "./brand-answers";
import { readNamedFiles } from "./open-files";

const words = new Map([
  ["Língua Estrangeira", "Foreign language"],
  ["Língua Inglesa", "English language"],
  ["Língua Espanhola", "Spanish language"],
  ["Inglês", "English"],
  ["Espanhol", "Spanish"],
]);

const userPrompt = z.object({
  content: z.array(z.object({ text: z.string(), type: z.literal("text") })),
  role: z.literal("user"),
});

const heldOrBlocked = holdInsideRuns(failGatewayCall);

function toModelAnswer(answer: object): Response {
  return Response.json({
    content: [{ text: JSON.stringify(answer), type: "text" }],
    finishReason: { raw: "stop", unified: "stop" },
    usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
    warnings: [],
  });
}

/** @public The API's E2E build uses this fetch for every model call. */
export const blockTestGatewayFetch: typeof fetch = async (...args) => {
  const body = args[1]?.body;

  if (typeof body === "string") {
    const prompt = z.object({ prompt: z.array(z.unknown()) }).safeParse(JSON.parse(body))
      .data?.prompt;

    const text =
      prompt
        ?.flatMap((message) => userPrompt.safeParse(message).data?.content ?? [])
        .map((part) => part.text)
        .join("\n") ?? "";

    const id = /<untrusted_input name="EXAM">\s*Exam (?<id>[\da-f-]{36})\s*</u.exec(text)?.groups
      ?.id;

    if (id) {
      await appendFile(join(tmpdir(), `zoonk-exam-words-${id}`), "call\n");

      const translations = Array.from(
        text.matchAll(/^(?<number>\d+)\. \[\w+\] (?<source>.+)$/gmu),
        ([, index, source = ""]) => ({ id: Number(index), text: words.get(source) ?? source }),
      );

      return toModelAnswer({ translations });
    }

    const forBrands = answerForBrands(text, await readNamedFiles(text));

    if (forBrands !== undefined) {
      return forBrands ? toModelAnswer(forBrands) : failGatewayCall(...args);
    }
  }

  return heldOrBlocked(...args);
};
