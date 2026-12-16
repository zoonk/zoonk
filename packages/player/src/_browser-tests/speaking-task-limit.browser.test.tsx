import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { CallPreview } from "@zoonk/learn/language/conversation/call-preview";
import { SpeakingPracticeScreen } from "@zoonk/learn/language/exam-speaking/speaking-practice-screen";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLearnScreen } from "../_test-utils/learn-screen";

const TASK: Omit<SpeakingPaperView["tasks"][number], "activity" | "key" | "name"> = {
  criteria: [
    { key: "fluency", name: "Fluidez" },
    { key: "accuracy", name: "Corrección" },
  ],
  lastTry: { atLevel: 1, conversationId: "result", nearLevel: 0, rated: 2 },
  minutes: { max: 7, min: 6 },
  mode: "interaction",
  options: 1,
  prepMinutes: 10,
  prepShared: null,
  role: "examiner",
  stimulus: "topic",
};

const PAPER: SpeakingPaperView = {
  access: "callsPaused",
  exam: "dele",
  language: "es",
  level: "B2",
  minutes: { max: 20, min: 15 },
  paper: "Expresión e interacción orales",
  prepMinutes: 20,
  prepTasks: ["t1", "t2"],
  source: "https://examenes.cervantes.es",
  tasks: [
    { ...TASK, activity: "weighProposals", key: "t1", name: "Tarea 1: Valorar propuestas" },
    {
      ...TASK,
      activity: "describePhoto",
      key: "t2",
      lastTry: null,
      name: "Tarea 2: Describir una fotografía",
    },
  ],
  title: "DELE B2",
};

describe("a speaking task that cannot start", () => {
  it("explains a pause at the opened task and leaves the last result available", async () => {
    renderLearnScreen(
      <SpeakingPracticeScreen
        backHref="/today"
        calls={{
          call: {
            character: null,
            defaultMinutes: 2,
            limit: null,
            minutes: [],
            paused: true,
            plusMinutes: [],
          },
          current: null,
          earlier: [],
          goalId: "goal",
          hasPaper: true,
          mock: null,
          personal: null,
          time: null,
        }}
        history={{ items: [], nextCursor: null }}
        more={vi.fn()}
        openTask={null}
        paper={PAPER}
        preview={() => "/call"}
        resultHref={(id) => `/conversation/${id}`}
      />,
    );

    const first = page.getByRole("listitem").filter({ hasText: "Weigh up proposals" });
    const second = page.getByRole("listitem").filter({ hasText: "Describe a photo" });
    const notice = "Calls are paused";

    await expect.element(page.getByText(notice)).toBeVisible();

    await expect.element(page.getByRole("heading", { name: "Call now" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("link", { name: "Choose a situation" })).toBeVisible();

    await first.getByRole("button").click();

    await expect.element(first.getByText(notice)).toBeVisible();

    await expect
      .element(first.getByRole("link", { name: "Last result" }))
      .toHaveAttribute("href", "/conversation/result");

    await expect.element(first.getByRole("link", { name: "Open" })).not.toBeInTheDocument();

    await second.getByRole("button").click();

    await expect.element(second.getByText(notice)).toBeVisible();

    await expect.element(page.getByText(notice)).toBeVisible();
    await expect.element(second.getByRole("link", { name: "Open" })).not.toBeInTheDocument();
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
          page={{ intro: null, title: "DELE", topics: ["Describe a photo"] }}
          source={
            kind === "personal" ? { goalId: "abc", kind } : { goalId: "abc", kind, task: "t2" }
          }
          prepare={prepare}
          reread={vi.fn()}
          rereading={false}
          onStart={vi.fn()}
        />,
      );

      if (kind === "personal") {
        await page.getByRole("button", { name: "Buy a train ticket" }).click();
      }

      const start = page.getByRole("button", { name: "Get the call ready" });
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
