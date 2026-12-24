import { generateText } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("no AI spend", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("uses the test-disabled gateway for a model named by ID", async () => {
    const network = vi.fn<typeof fetch>().mockRejectedValue(new Error("Unexpected network call"));
    vi.stubGlobal("fetch", network);

    await expect(
      generateText({ maxRetries: 0, model: "openai/gpt-test", prompt: "Hello" }),
    ).rejects.toThrow(/AI Gateway calls are disabled during tests/u);

    expect(network).not.toHaveBeenCalled();
  });

  it("leaves a test run's own fetches in place with the switch set", async () => {
    vi.resetModules();
    vi.stubEnv("ZOONK_NO_AI_SPEND", "1");
    vi.stubEnv("OPENAI_API_KEY", "openai-test-key");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "google-test-key");
    const network = vi.fn<typeof fetch>().mockRejectedValue(new Error("Unexpected network call"));
    vi.stubGlobal("fetch", network);

    const [{ zoonkGateway }, { directOpenAI }, { isGeminiLiveAvailable }, { postGeminiLive }] =
      await Promise.all([
        import("./gateway"),
        import("./direct-providers"),
        import("./tasks/live-calls/gemini-live/gemini-live-availability"),
        import("./tasks/live-calls/gemini-live/gemini-live-api"),
      ]);

    expect(isGeminiLiveAvailable()).toBe(true);

    const options = { maxRetries: 0, prompt: "Hello" };

    await expect(
      generateText({ ...options, model: zoonkGateway("openai/gpt-test") }),
    ).rejects.toThrow(/AI Gateway calls are disabled during tests/u);

    await expect(generateText({ ...options, model: directOpenAI("gpt-test") })).rejects.toThrow(
      /Direct provider calls are disabled during tests/u,
    );

    await expect(postGeminiLive({ body: {}, signal: AbortSignal.timeout(1000) })).rejects.toThrow(
      /Direct provider calls are disabled during tests/u,
    );

    expect(network).not.toHaveBeenCalled();
  });

  it.each(["1", "true", "hold"])(
    "keeps paid providers offline with the switch set to %s",
    async (value) => {
      vi.resetModules();
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("VITEST", "false");
      vi.stubEnv("E2E_TESTING", "false");
      vi.stubEnv("ZOONK_NO_AI_SPEND", value);
      vi.stubEnv("AI_GATEWAY_API_KEY", "gateway-test-key");
      vi.stubEnv("OPENAI_API_KEY", "openai-test-key");
      vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "google-test-key");
      const network = vi.fn<typeof fetch>().mockRejectedValue(new Error("Unexpected network call"));
      vi.stubGlobal("fetch", network);

      const [{ zoonkGateway }, { directOpenAI }, { isGeminiLiveAvailable }, { postGeminiLive }] =
        await Promise.all([
          import("./gateway"),
          import("./direct-providers"),
          import("./tasks/live-calls/gemini-live/gemini-live-availability"),
          import("./tasks/live-calls/gemini-live/gemini-live-api"),
        ]);

      expect(isGeminiLiveAvailable()).toBe(false);

      const options = { maxRetries: 0, prompt: "Hello" };
      const blocked = /paid AI calls are disabled/iu;

      await expect(
        generateText({ ...options, model: zoonkGateway("openai/gpt-test") }),
      ).rejects.toThrow(blocked);

      await expect(generateText({ ...options, model: directOpenAI("gpt-test") })).rejects.toThrow(
        blocked,
      );

      await expect(postGeminiLive({ body: {}, signal: AbortSignal.timeout(1000) })).rejects.toThrow(
        blocked,
      );

      expect(network).not.toHaveBeenCalled();
    },
  );
});
