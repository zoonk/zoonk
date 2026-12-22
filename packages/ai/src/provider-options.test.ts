import { describe, expect, it } from "vitest";
import { buildImageCalls, buildProviderOptions } from "./provider-options";

describe(buildProviderOptions, () => {
  it("adds provider order for fallback-enabled models", () => {
    expect(
      buildProviderOptions({
        fallbackModels: ["google/gemini-3-flash", "anthropic/claude-haiku-4.5"],
        model: "openai/gpt-6-sol",
        serviceTier: undefined,
        useFallback: true,
      }),
    ).toStrictEqual({
      gateway: {
        models: ["google/gemini-3-flash", "anthropic/claude-haiku-4.5"],
        order: ["openai", "azure", "google", "anthropic", "vertex"],
      },
    });
  });

  it("skips fallback models when fallback routing is disabled", () => {
    expect(
      buildProviderOptions({
        fallbackModels: ["openai/gpt-6-luna"],
        model: "google/gemini-3-flash",
        serviceTier: undefined,
        useFallback: false,
      }),
    ).toStrictEqual({
      gateway: { models: [], order: ["google", "vertex", "openai", "azure", "anthropic"] },
    });
  });

  it("asks the gateway for the flex tier for background work", () => {
    expect(
      buildProviderOptions({
        fallbackModels: ["anthropic/claude-opus-5.5"],
        model: "openai/gpt-6-sol",
        serviceTier: "flex",
        useFallback: true,
      }),
    ).toStrictEqual({
      gateway: {
        models: ["anthropic/claude-opus-5.5"],
        order: ["openai", "azure", "google", "anthropic", "vertex"],
        serviceTier: "flex",
      },
    });
  });

  it("leaves out a tier the model doesn't offer, which our provider key would refuse", () => {
    expect(
      buildProviderOptions({
        fallbackModels: ["anthropic/claude-opus-5.5"],
        model: "openai/gpt-6.2-sol",
        serviceTier: "flex",
        useFallback: true,
      }).gateway,
    ).not.toHaveProperty("serviceTier");
  });

  it("lets the first model that takes tiers decide when Claude answers first", () => {
    expect(
      buildProviderOptions({
        fallbackModels: ["openai/gpt-6-luna"],
        model: "anthropic/claude-haiku-5.5",
        serviceTier: "flex",
        useFallback: true,
      }).gateway.serviceTier,
    ).toBe("flex");

    expect(
      buildProviderOptions({
        fallbackModels: ["openai/gpt-6.2-sol"],
        model: "anthropic/claude-opus-5.5",
        serviceTier: "flex",
        useFallback: true,
      }).gateway,
    ).not.toHaveProperty("serviceTier");
  });

  it("asks the gateway to serve the same model fast", () => {
    expect(
      buildProviderOptions({
        fallbackModels: [],
        model: "openai/gpt-6.1-terra",
        serviceTier: "priority",
        speed: "fast",
        useFallback: true,
      }),
    ).toStrictEqual({
      gateway: {
        models: [],
        order: ["openai", "azure", "google", "anthropic", "vertex"],
        serviceTier: "priority",
        speed: "fast",
      },
    });
  });

  it("doesn't fall back to the model a private scope already chose from the chain", () => {
    expect(
      buildProviderOptions({
        fallbackModels: ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"],
        model: "openai/gpt-6-luna",
        serviceTier: undefined,
        useFallback: true,
      }).gateway.models,
    ).toStrictEqual(["anthropic/claude-haiku-5.5"]);
  });

  it("names each provider's reasoning when a fallback reasons at its own level", () => {
    expect(
      buildProviderOptions({
        fallbackModels: [{ model: "anthropic/claude-sonnet-5.5", reasoning: "high" }],
        model: "openai/gpt-6.1-terra",
        reasoning: "low",
        serviceTier: undefined,
        useFallback: true,
      }),
    ).toStrictEqual({
      anthropic: { effort: "high" },
      gateway: {
        models: ["anthropic/claude-sonnet-5.5"],
        order: ["openai", "azure", "google", "anthropic", "vertex"],
      },
      openai: { reasoningEffort: "low" },
    });
  });

  it("leaves a main model without a reasoning option of its own at the call's level", () => {
    expect(
      buildProviderOptions({
        fallbackModels: [
          { model: "google/gemini-3.8-flash", reasoning: "low" },
          "anthropic/claude-haiku-5.5",
        ],
        model: "meta/muse-ember",
        reasoning: "high",
        serviceTier: undefined,
        useFallback: true,
      }),
    ).toStrictEqual({
      anthropic: { effort: "high" },
      gateway: { models: ["google/gemini-3.8-flash", "anthropic/claude-haiku-5.5"] },
      google: { thinkingConfig: { thinkingLevel: "low" } },
    });
  });

  it("leaves reasoning to the call when the models that can answer share it", () => {
    const fallbackModels = [{ model: "anthropic/claude-sonnet-5.5", reasoning: "high" }] as const;

    expect(
      buildProviderOptions({
        fallbackModels,
        model: "openai/gpt-6.1-terra",
        reasoning: "low",
        serviceTier: undefined,
        useFallback: false,
      }),
    ).toStrictEqual({
      gateway: { models: [], order: ["openai", "azure", "google", "anthropic", "vertex"] },
    });

    expect(
      buildProviderOptions({
        fallbackModels: [...fallbackModels, "openai/gpt-6-luna"],
        model: "anthropic/claude-opus-5.5",
        reasoning: "high",
        serviceTier: undefined,
        useFallback: true,
      }),
    ).toStrictEqual({
      gateway: {
        models: ["anthropic/claude-sonnet-5.5", "openai/gpt-6-luna"],
        order: ["anthropic", "google", "vertex", "openai", "azure"],
      },
    });
  });

  it("refuses a chain whose reasoning the gateway can't set per model", () => {
    const sonnetAtHigh = { model: "anthropic/claude-sonnet-5.5", reasoning: "high" } as const;

    expect(() =>
      buildProviderOptions({
        fallbackModels: [sonnetAtHigh],
        model: "anthropic/claude-opus-5.5",
        reasoning: "low",
        serviceTier: undefined,
        useFallback: true,
      }),
    ).toThrow("anthropic");

    expect(() =>
      buildProviderOptions({
        fallbackModels: [sonnetAtHigh],
        model: "openai/gpt-6.1-terra",
        serviceTier: undefined,
        useFallback: true,
      }),
    ).toThrow("openai/gpt-6.1-terra");

    expect(() =>
      buildProviderOptions({
        fallbackModels: [{ model: "meta/muse-ember", reasoning: "high" }],
        model: "openai/gpt-6.1-terra",
        reasoning: "low",
        serviceTier: undefined,
        useFallback: true,
      }),
    ).toThrow("meta/muse-ember");
  });
});

describe(buildImageCalls, () => {
  const flare = {
    model: "openai/gpt-image-2.5-flare",
    promptTraining: false,
    quality: "low",
    size: "1024x1024",
    useFallback: true,
  } as const;

  const openai = { output_format: "webp", quality: "low" };

  it("lets shared Library pictures fall back to FLUX and Recraft, after Sunburst and MAI-Image", () => {
    expect(buildImageCalls({ ...flare, promptTraining: true })).toStrictEqual([
      {
        model: flare.model,
        providerOptions: {
          gateway: {
            models: [
              "openai/gpt-image-2.5-sunburst",
              "microsoft/mai-image-2.7-flash",
              "bfl/flux-3.1-image",
              "recraft/recraft-v4.1-utility",
            ],
          },
          openai,
        },
      },
    ]);
  });

  it("leaves Recraft out of sizes it can't draw", () => {
    const [call] = buildImageCalls({ ...flare, promptTraining: true, size: "1024x1280" });

    expect(call?.providerOptions.gateway.models).toStrictEqual([
      "openai/gpt-image-2.5-sunburst",
      "microsoft/mai-image-2.7-flash",
      "bfl/flux-3.1-image",
    ]);
  });

  it("keeps pictures that can't train with providers that don't train on prompts", () => {
    expect(buildImageCalls({ ...flare, quality: "medium" })).toStrictEqual([
      {
        model: flare.model,
        providerOptions: {
          gateway: { models: ["openai/gpt-image-2.5-sunburst", "microsoft/mai-image-2.7-flash"] },
          openai: { output_format: "webp", quality: "medium" },
        },
      },
    ]);
  });

  it("gives Muse a call without OpenAI's options, which it refuses, and OpenAI's models one with them", () => {
    const fallbackModels = [
      "meta/muse-image-2.0",
      "microsoft/mai-image-2.7-flash",
      "openai/gpt-image-2.5-sunburst",
    ];

    expect(buildImageCalls({ ...flare, fallbackModels })).toStrictEqual([
      { model: flare.model, providerOptions: { gateway: { models: [] }, openai } },
      {
        model: "meta/muse-image-2.0",
        providerOptions: { gateway: { models: ["microsoft/mai-image-2.7-flash"] } },
      },
      {
        model: "openai/gpt-image-2.5-sunburst",
        providerOptions: { gateway: { models: [] }, openai },
      },
    ]);
  });
});
