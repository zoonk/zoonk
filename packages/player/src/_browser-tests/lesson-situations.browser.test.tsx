import { goldenSituations } from "@zoonk/core/library/simulations/situation-fixtures";
import { type SimulationContent } from "@zoonk/core/library/steps/contract/simulation-content";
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

describe("situation screens", () => {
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
});
