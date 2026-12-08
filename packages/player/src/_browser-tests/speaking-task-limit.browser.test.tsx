import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { SpeakingPracticeScreen } from "@zoonk/learn/language/exam-speaking/speaking-practice-screen";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "../_test-utils/render";

const ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: { buddy: "/buddy", journey: "/plan", signUp: "/login", today: "/", upgrade: "/plus" },
};

const TASK: Omit<SpeakingPaperView["tasks"][number], "activity" | "key" | "name"> = {
  criteria: [{ key: "fluency", name: "Fluidez" }],
  lastTry: null,
  minutes: { max: 7, min: 6 },
  mode: "interaction",
  options: 1,
  prepMinutes: 10,
  prepShared: null,
  role: "examiner",
  stimulus: "topic",
};

const PAPER: SpeakingPaperView = {
  access: "open",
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
    { ...TASK, activity: "describePhoto", key: "t2", name: "Tarea 2: Describir una fotografía" },
  ],
  title: "DELE B2",
};

describe("a speaking task refused for call time", () => {
  it("says why under the Start that was refused, not under another task", async () => {
    const onStart = vi.fn(async () => ({
      limit: {
        availableAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        period: "rolling30Days" as const,
        tier: "plus" as const,
      },
    }));

    render(
      <LearnProvider adapters={ADAPTERS}>
        <SpeakingPracticeScreen
          backHref="/plan"
          onStart={onStart}
          openTask="t2"
          paper={PAPER}
          resultHref={(id) => `/conversation/${id}`}
        />
      </LearnProvider>,
    );

    const first = page.getByRole("listitem").filter({ hasText: "Weigh up proposals" });
    const second = page.getByRole("listitem").filter({ hasText: "Describe a photo" });

    await second.getByRole("button", { name: "Start" }).click();

    await expect
      .element(second.getByRole("alert").getByText("You've used your call time"))
      .toBeVisible();

    expect(onStart).toHaveBeenCalledWith("t2");
    await expect.element(first.getByRole("alert")).not.toBeInTheDocument();
  });
});
