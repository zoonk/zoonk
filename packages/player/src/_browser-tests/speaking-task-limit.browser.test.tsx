import { type SpeakingTaskPreview } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { CallPreview } from "@zoonk/learn/language/conversation/call-preview";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLearnScreen } from "../_test-utils/learn-screen";

const SPEAKING_TASK: SpeakingTaskPreview = {
  language: "es",
  level: "B2",
  number: 2,
  task: {
    activity: "describePhoto",
    criteria: [
      { key: "fluency", name: "Fluidez" },
      { key: "accuracy", name: "Corrección" },
    ],
    key: "t2",
    lastTry: { atLevel: 1, conversationId: "result", nearLevel: 0, rated: 2 },
    minutes: { max: 7, min: 6 },
    mode: "interaction",
    name: "Tarea 2: Describir una fotografía",
    options: 1,
    prepMinutes: 10,
    prepShared: null,
    role: "examiner",
    stimulus: "photos",
  },
  taskCount: 3,
  title: "DELE B2",
};

const PAUSED = {
  character: null,
  defaultMinutes: 2,
  limit: null,
  minutes: [],
  paused: true,
  plusMinutes: [],
};

describe("a speaking task that cannot start", () => {
  it("explains a pause and leaves the last result available", async () => {
    renderLearnScreen(
      <CallPreview
        exitHref="/speaking"
        page={{ call: PAUSED, intro: null, speakingTask: SPEAKING_TASK, title: "DELE B2" }}
        source={{ goalId: "abc", kind: "examSpeaking", task: "t2" }}
        prepare={vi.fn()}
        reread={vi.fn()}
        rereading={false}
        resultHref={(id) => `/conversation/${id}`}
        onStart={vi.fn()}
      />,
    );

    await expect.element(page.getByText("Calls are paused")).toBeVisible();

    await expect
      .element(page.getByRole("link", { name: "Last result" }))
      .toHaveAttribute("href", "/conversation/result");

    await expect.element(page.getByRole("button", { name: "Continue" })).not.toBeInTheDocument();
  });

  it.each([
    ["examSpeaking", "You’ve used your call time"],
    ["personal", "You’ve reached your limit"],
  ] as const)(
    "explains the %s limit and waits for a fresh tap after it expires",
    async (kind, title) => {
      const prepare = vi.fn(async () => ({
        limit: {
          availableAt: new Date(Date.now() + 1500).toISOString(),
          period: "rolling30Days" as const,
          tier: "free" as const,
        },
        status: "limit" as const,
      }));

      renderLearnScreen(
        <CallPreview
          exitHref="/speaking"
          page={{
            intro: null,
            speakingTask: kind === "examSpeaking" ? SPEAKING_TASK : null,
            title: "DELE",
          }}
          source={
            kind === "personal" ? { goalId: "abc", kind } : { goalId: "abc", kind, task: "t2" }
          }
          prepare={prepare}
          reread={vi.fn()}
          rereading={false}
          resultHref={(id) => `/conversation/${id}`}
          onStart={vi.fn()}
        />,
      );

      if (kind === "personal") {
        await page.getByRole("textbox").fill("Buy a train ticket");
      }

      const start = page.getByRole("button", { name: "Continue" });
      await start.click();

      await expect.element(page.getByText(title)).toBeVisible();
      await expect.element(start).not.toBeInTheDocument();
      await expect.element(start).toBeVisible();
      expect(prepare).toHaveBeenCalledOnce();

      await start.click();

      expect(prepare).toHaveBeenCalledTimes(2);
    },
  );
});
