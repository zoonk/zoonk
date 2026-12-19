import { goldenSituations } from "@zoonk/core/library/simulations/situation-fixtures";
import {
  type SimulationContent,
  type SituationChoice,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationWorld } from "@zoonk/core/situations/contract";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { pressOnPage } from "../_test-utils/activity-player";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import { SituationHostProvider } from "../lesson/steps/simulation/situation-host";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep } from "../preview/preview-steps";

const { parcelamento } = goldenSituations;

function situationScreen(screen: SimulationContent["screen"]) {
  return contentStep("simulation", { content: { screen, situation: parcelamento } });
}

function openSituation() {
  const adapters = {
    keepRun: vi.fn(async () => null),
    saveExploration: vi.fn(async () => true),
    saveRule: vi.fn(async () => null),
  };

  const wayBack = situationScreen({ kind: "wayBack" });
  const rule = situationScreen({ kind: "rule", slot: "reserveRule" });
  const end = explanationStep({ text: "A parcela sai todo mês.", title: "Parcela" });

  renderLessonPlayer({
    children: (
      <SituationHostProvider
        adapters={adapters}
        saved={{}}
        worldHref={(worldId) => `/worlds/${worldId}`}
        worlds={[]}
      >
        <LessonPlayerShell />
      </SituationHostProvider>
    ),
    lesson: buildLesson([wayBack, rule, end]),
  });

  return { adapters, rule, wayBack };
}

const january = (save: number): SituationChoice[] => [
  { beat: "jan", inputs: { save }, move: "buy" },
];

/** A learner who kept R$ 40 in January on the way back and saved a R$ 50 rule, back in the lesson. */
function replaySituation() {
  const adapters = {
    keepRun: vi.fn(async () => null),
    saveExploration: vi.fn(async () => true),
    saveRule: vi.fn(async () => null),
  };

  const run = situationScreen({ kind: "run" });
  const wayBack = situationScreen({ kind: "wayBack" });
  const rule = situationScreen({ kind: "rule", slot: "reserveRule" });
  const lesson = buildLesson([run, wayBack, rule]);

  const world: SituationWorld = {
    decisions: [
      {
        choices: january(4000),
        keptAt: "2026-12-18T12:00:00.000Z",
        label: "Máquina em 6x",
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        start: null,
        stepId: wayBack.id,
        turn: "jan",
      },
    ],
    dropped: [],
    pending: [],
    rules: [
      {
        action: "keep",
        actionLabel: "guardar",
        afterAmount: null,
        beforeAction: "vou",
        beforeTrigger: "Quando eu",
        slot: "reserveRule",
        stepId: rule.id,
        trigger: "onBuy",
        triggerLabel: "parcelar",
        unit: { currency: "BRL", kind: "money", minorDigits: 2 },
        value: 5000,
      },
    ],
    title: "Minha casa",
    values: [],
    worldId: "minhaCasa",
  };

  renderLessonPlayer({
    children: (
      <SituationHostProvider
        adapters={adapters}
        saved={{ [run.id]: january(0), [wayBack.id]: january(4000) }}
        worldHref={(worldId) => `/worlds/${worldId}`}
        worlds={[world]}
      >
        <LessonPlayerShell />
      </SituationHostProvider>
    ),
    lesson,
  });

  return { adapters, rule, wayBack };
}

describe("situation screens", () => {
  it("keep a run's confirmed moves when the learner clears the move they're on", async () => {
    renderLessonPlayer({
      lesson: buildLesson([
        contentStep("simulation", {
          content: { screen: { kind: "run" }, situation: goldenSituations.atomicLight },
        }),
      ]),
    });

    await page.getByRole("radio", { name: /Red lamp/u }).click();
    await page.getByRole("button", { name: "See result" }).click();

    const side = page.getByRole("radio", { name: /From the side of the tube/u });
    await side.click();
    await side.click();

    await expect
      .element(page.getByText("Where do you look to see if the atoms took the light in?"))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "See result" })).toBeDisabled();
  });

  it("offer to keep a way back only once the learner changed a move", async () => {
    openSituation();

    await expect.element(page.getByRole("button", { name: "Continue" })).toBeEnabled();

    await expect
      .element(page.getByRole("button", { name: "Keep this one" }))
      .not.toBeInTheDocument();

    await page.getByRole("button", { name: "More Guardar em janeiro" }).click();

    await expect.element(page.getByRole("button", { name: "Keep this one" })).toBeEnabled();
  });

  it("keep the learner's way back and rule when they go forward by key, as the button does", async () => {
    const { adapters, rule, wayBack } = openSituation();
    const more = page.getByRole("button", { name: "More Guardar em janeiro" });

    await more.click();
    await more.click();
    await more.click();
    await pressOnPage("ArrowRight");

    expect(adapters.keepRun).toHaveBeenCalledWith({
      choices: [expect.objectContaining({ beat: "jan", inputs: { save: 3000 }, move: "buy" })],
      stepId: wayBack.id,
    });

    await expect
      .element(page.getByText("Faça uma regra para a próxima compra parcelada."))
      .toBeVisible();

    await pressOnPage("ArrowRight");

    expect(adapters.saveRule).toHaveBeenCalledWith({
      action: "keep",
      slot: "reserveRule",
      stepId: rule.id,
      trigger: "onBuy",
      value: 3000,
    });
  });

  it("keep what a replayed lesson shows: the kept January and the saved rule, not the run's defaults", async () => {
    const { adapters, rule, wayBack } = replaySituation();

    await page.getByRole("button", { name: "See result" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect.element(page.getByText("R$50", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Save rule" }).click();

    expect(adapters.keepRun.mock.calls).toStrictEqual([
      [{ choices: [expect.objectContaining({ inputs: { save: 4000 } })], stepId: wayBack.id }],
    ]);

    expect(adapters.saveRule).toHaveBeenCalledWith(
      expect.objectContaining({ stepId: rule.id, value: 5000 }),
    );
  });

  it("save the rule a learner comes back to after Not now", async () => {
    const { adapters, rule } = openSituation();

    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Not now" }).click();

    await expect.element(page.getByText("A parcela sai todo mês.")).toBeVisible();
    expect(adapters.saveRule).not.toHaveBeenCalled();

    await pressOnPage("ArrowLeft");
    await page.getByRole("button", { name: "Save rule" }).click();

    expect(adapters.saveRule).toHaveBeenCalledWith(
      expect.objectContaining({ slot: "reserveRule", stepId: rule.id }),
    );
  });

  it("continue past a rule with nowhere to save it", async () => {
    renderLessonPlayer({
      lesson: buildLesson([situationScreen({ kind: "rule", slot: "reserveRule" })]),
    });

    await expect
      .element(page.getByText("Faça uma regra para a próxima compra parcelada."))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Continue" })).toBeEnabled();
    await expect.element(page.getByRole("button", { name: "Save rule" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Not now" })).not.toBeInTheDocument();
  });
});
