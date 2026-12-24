import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { zoonkDefaultProvider } from "@zoonk/ai/gateway";
import { type ImageModelMiddleware, type LanguageModelMiddleware, wrapProvider } from "ai";

const POLL_MS = 1000;
const NAME_LENGTH = 12;

function toName(asked: unknown): string {
  return createHash("sha256").update(JSON.stringify(asked)).digest("hex").slice(0, NAME_LENGTH);
}

/** JSON has no bytes or dates, which a picture and an answer's time are. */
function write(path: string, value: unknown): void {
  writeFileSync(
    path,
    JSON.stringify(
      value,
      (_key, entry: unknown) =>
        entry instanceof Uint8Array ? { base64: Buffer.from(entry).toString("base64") } : entry,
      1,
    ),
  );
}

function read<Value>(path: string): Value {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- This file wrote it, from the same type.
  return JSON.parse(readFileSync(path, "utf8"), (key, entry: unknown) => {
    if (typeof entry === "object" && entry !== null && "base64" in entry) {
      return new Uint8Array(Buffer.from(String(entry.base64), "base64"));
    }

    return key === "timestamp" && typeof entry === "string" ? new Date(entry) : entry;
  }) as Value;
}

type Prompt = Parameters<NonNullable<LanguageModelMiddleware["wrapGenerate"]>>[0]["params"];
type Answer = Awaited<ReturnType<NonNullable<LanguageModelMiddleware["wrapGenerate"]>>>;

/** An answer already on disk was paid for once, so playing it again counts nothing. */
function withoutCost(answer: Answer): Answer {
  const { gateway, ...others } = answer.providerMetadata ?? {};

  return {
    ...answer,
    providerMetadata: { ...others, gateway: { ...gateway, cost: "0", marketCost: "0" } },
  };
}

function toText(prompt: Prompt["prompt"]): string {
  return prompt
    .map(({ content, role }) => {
      const text =
        typeof content === "string"
          ? content
          : content.map((part) => (part.type === "text" ? part.text : `[${part.type}]`)).join("\n");

      return `<<<${role}>>>\n${text}`;
    })
    .join("\n\n");
}

async function waitForFile(path: string, signal?: AbortSignal): Promise<string> {
  while (!existsSync(path)) {
    signal?.throwIfAborted();
    // oxlint-disable-next-line eslint/no-await-in-loop -- It waits for one file, checked once a second.
    await new Promise((resolve) => {
      setTimeout(resolve, POLL_MS);
    });
  }

  return readFileSync(path, "utf8");
}

/** The prompt goes to a file as the model would get it, and the answer comes from the file beside it. */
async function answerByHand({
  folder,
  name,
  params,
}: {
  folder: string;
  name: string;
  params: Prompt;
}): Promise<Answer> {
  const schema = params.responseFormat?.type === "json" ? params.responseFormat.schema : null;
  const asked = `${toText(params.prompt)}${schema ? `\n\n<<<schema>>>\n${JSON.stringify(schema)}` : ""}`;

  writeFileSync(join(folder, `${name}.prompt.md`), asked);
  const text = await waitForFile(join(folder, `${name}.answer.txt`), params.abortSignal);

  return {
    content: [{ text, type: "text" }],
    finishReason: { raw: "stop", unified: "stop" },
    usage: {
      inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 0, total: 0 },
      outputTokens: { reasoning: 0, text: 0, total: 0 },
    },
    warnings: [],
  };
}

/**
 * Keeps every answer in a folder, by what was asked, so a run started again pays only for what's
 * new. With `byHand`, each call to a model of that maker waits for a person or an agent to answer.
 */
export function saveAnswers({ byHand, folder }: { byHand: string | null; folder: string }): void {
  mkdirSync(folder, { recursive: true });

  const language: LanguageModelMiddleware = {
    specificationVersion: "v4",
    wrapGenerate: async ({ doGenerate, model, params }) => {
      const name = toName([model.modelId, params.prompt, params.responseFormat ?? null]);
      const path = join(folder, `${name}.json`);

      if (existsSync(path)) {
        return withoutCost(read<Answer>(path));
      }

      const answer =
        byHand && model.modelId.startsWith(byHand)
          ? await answerByHand({ folder, name, params })
          : await doGenerate();

      write(path, answer);
      return answer;
    },
  };

  const image: ImageModelMiddleware = {
    specificationVersion: "v4",
    wrapGenerate: async ({ doGenerate, model, params }) => {
      const path = join(folder, `${toName([model.modelId, params.prompt, params.size])}.json`);

      if (existsSync(path)) {
        return read<Awaited<ReturnType<typeof doGenerate>>>(path);
      }

      const answer = await doGenerate();
      write(path, answer);
      return answer;
    },
  };

  globalThis.AI_SDK_DEFAULT_PROVIDER = wrapProvider({
    imageModelMiddleware: image,
    languageModelMiddleware: language,
    provider: zoonkDefaultProvider,
  });
}
