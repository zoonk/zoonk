import { globSync, readFileSync } from "node:fs";
import { generateText, streamText, transcribe } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AiExit, runWithAiClosed, runWithAiOpen, watchAiExits } from "./ai-lock";
import { NO_PROMPT_TRAINING } from "./data-protection";
import { directOpenAI } from "./direct-providers";
import { zoonkGateway } from "./gateway";
import { assessPronunciation } from "./tasks/language/assess-pronunciation";
import { transcribeWithAzureSpeech } from "./tasks/language/azure-speech-transcript";
import { postGeminiLive } from "./tasks/live-calls/gemini-live/gemini-live-api";
import { callGptLive, openGptLiveSideband } from "./tasks/live-calls/gpt-live/gpt-live-api";
import { TRANSCRIPTION_MODELS, transcribeSpeech } from "./tasks/language/transcribe-speech";

vi.mock("server-only", () => ({}));

const REFUSED = /AI is off for this work/u;
const BLOCKED_AFTER_THE_LOCK = /disabled during tests/u;
const STUDENT = { allows: "student", onCost: () => null, schoolId: "school" } as const;
const call = { maxRetries: 0, model: "openai/gpt-test", prompt: "Hello" };
const audio = new Uint8Array([1]);
const signal = AbortSignal.timeout(5000);

const exits: AiExit[] = [];
let stop: () => void;

async function readStream() {
  const errors: unknown[] = [];
  const { textStream } = streamText({ ...call, onError: ({ error }) => errors.push(error) });
  await Array.fromAsync(textStream);
  throw errors[0];
}

function aboutStudent<T>(work: () => Promise<T>) {
  return runWithAiClosed(() => runWithAiOpen(STUDENT, work));
}

async function sendGatewayRequest(gateway: object) {
  return zoonkGateway("openai/gpt-test").doGenerate({
    prompt: [{ content: [{ text: "Hello", type: "text" }], role: "user" }],
    providerOptions: { gateway: { ...gateway } },
  });
}

/** The lock itself, and reads of our prices and our budget. */
const NO_MODEL = new Set([
  "src/_utils/ai-exit.ts",
  "src/local-spend/local-budget.ts",
  "src/pricing/gateway-prices.ts",
]);

describe("the lock on a school's AI", () => {
  beforeEach(() => {
    exits.length = 0;
    stop = watchAiExits((exit) => exits.push(exit));
  });

  afterEach(() => {
    stop();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("leaves every call outside a school as it was", async () => {
    await expect(generateText(call)).rejects.toThrow(BLOCKED_AFTER_THE_LOCK);
    expect(exits).toStrictEqual(["gateway"]);
  });

  it.each([
    ["an answer", () => generateText(call)],
    ["a stream", readStream],
    [
      "a transcript",
      () =>
        transcribe({ audio, maxRetries: 0, model: zoonkGateway.transcriptionModel("openai/x") }),
    ],
    ["a direct provider", () => generateText({ ...call, model: directOpenAI("gpt-test") })],
    ["a Gemini call", () => postGeminiLive({ body: {}, signal })],
    ["a GPT call", () => callGptLive({ body: {}, signal })],
    ["listening to a GPT call", async () => openGptLiveSideband("session")],
  ])("refuses %s while closed", async (_name, work) => {
    await expect(runWithAiClosed(work)).rejects.toThrow(REFUSED);
    expect(exits).toHaveLength(1);
  });

  it("refuses a recording Azure would hear", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");
    vi.stubEnv("E2E_TESTING", "false");
    vi.stubEnv("ZOONK_NO_AI_SPEND", "0");
    vi.stubEnv("AZURE_SPEECH_KEY", "azure-test-key");
    vi.stubEnv("AZURE_SPEECH_REGION", "westeurope");
    const network = vi.fn<typeof fetch>().mockRejectedValue(new Error("Unexpected network call"));
    vi.stubGlobal("fetch", network);
    const recording = { audio, language: "en", mediaType: "audio/webm" };

    await expect(runWithAiClosed(() => transcribeWithAzureSpeech(recording))).rejects.toThrow(
      REFUSED,
    );

    expect(network).not.toHaveBeenCalled();
  });

  it("stands at every way out this package has", () => {
    const unlocked = globSync("src/**/*.ts", { exclude: ["**/*.test.ts"] }).filter((file) => {
      const code = readFileSync(file, "utf8");

      return (
        /\bfetch\(|\bcreate(?:Gateway|OpenAI|Anthropic|GoogleGenerativeAI)\(|\(WebSocket\b/u.test(
          code,
        ) && !code.includes("_utils/ai-exit")
      );
    });

    expect(unlocked.filter((file) => !NO_MODEL.has(file))).toStrictEqual([]);
  });

  it("stays closed through waits, timers and calls sent together", async () => {
    await runWithAiClosed(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 1);
      });

      const sent = await Promise.allSettled([generateText(call), generateText(call)]);

      expect(sent.map((result) => result.status)).toStrictEqual(["rejected", "rejected"]);
      await expect(generateText(call)).rejects.toThrow(REFUSED);
    });

    await expect(generateText(call)).rejects.toThrow(BLOCKED_AFTER_THE_LOCK);
  });

  it("sends work about a student with nothing kept, and never through another exit", async () => {
    await expect(aboutStudent(() => generateText(call))).rejects.toThrow(BLOCKED_AFTER_THE_LOCK);

    const refused = /only goes to providers that keep nothing/u;

    await expect(aboutStudent(() => sendGatewayRequest(NO_PROMPT_TRAINING))).rejects.toThrow(
      refused,
    );

    await expect(
      aboutStudent(() =>
        sendGatewayRequest({
          ...NO_PROMPT_TRAINING,
          byok: { openai: [{ apiKey: "own" }] },
          zeroDataRetention: true,
        }),
      ),
    ).rejects.toThrow(refused);

    await expect(
      aboutStudent(() => generateText({ ...call, model: directOpenAI("gpt-test") })),
    ).rejects.toThrow(refused);

    await expect(aboutStudent(() => postGeminiLive({ body: {}, signal }))).rejects.toThrow(refused);
  });

  it("lets a student's voice reach one transcriber, and no other model", async () => {
    const said = { audio, language: "en" };

    const hear = (model: (typeof TRANSCRIPTION_MODELS)[number]) =>
      aboutStudent(() => transcribeSpeech({ ...said, model }));

    // Past the lock, so it carried both promises.
    await expect(hear("microsoft/mai-transcribe-2.5")).rejects.toThrow(BLOCKED_AFTER_THE_LOCK);

    const others = TRANSCRIPTION_MODELS.filter((model) => model !== "microsoft/mai-transcribe-2.5");
    const refused = /only goes to the one transcriber/u;

    await Promise.all(others.map((model) => expect(hear(model)).rejects.toThrow(refused)));

    await expect(aboutStudent(() => transcribeSpeech(said))).rejects.toThrow(refused);

    await expect(
      aboutStudent(() =>
        assessPronunciation({ ...said, expectedText: "Hello you", mediaType: "audio/wav" }),
      ),
    ).rejects.toThrow(refused);

    await expect(
      aboutStudent(() => transcribeWithAzureSpeech({ ...said, mediaType: "audio/wav" })),
    ).resolves.toBeNull();
  });
});
