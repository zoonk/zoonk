import { type BoundChallengePlan } from "./challenge-plan";
import { type WrittenChallengeCase } from "./challenge-schema";
import { type ChallengeScript } from "./challenge-script";

type PlanDecision = BoundChallengePlan["decisions"][number];
type ScriptDecision = ChallengeScript["decisions"][number];

type PlanChoice = PlanDecision["choices"][number];
type ScriptChoice = ScriptDecision["choices"][number];
type WrittenPanel = WrittenChallengeCase["panels"][number];

/** Choices that wait the same time and make the same facts known show those facts on one panel. */
function revealKey(planned: PlanChoice): string {
  return `${planned.timePasses}|${planned.establishes.toSorted().join(",")}`;
}

function shareReveals(
  pairs: readonly { planned: PlanChoice; written: ScriptChoice }[],
): Map<string, WrittenPanel> {
  const panels = new Map<string, WrittenPanel>();

  for (const { planned, written } of pairs) {
    const key = revealKey(planned);

    if (written.panel && !panels.has(key)) {
      panels.set(key, written.panel);
    }
  }

  return panels;
}

function assembleChoice({
  panels,
  planned,
  written,
}: {
  panels: ReadonlyMap<string, WrittenPanel>;
  planned: PlanChoice;
  written: ScriptChoice;
}): WrittenChallengeCase["nodes"][number]["choices"][number] {
  return {
    id: planned.id,
    next: planned.next,
    note: written.note,
    quality: planned.quality,
    replies: written.replies ?? [],
    text: written.text,
    timeJump: planned.timePasses
      ? { label: planned.timePasses, panel: panels.get(revealKey(planned)) ?? null }
      : null,
  };
}

export function assembleChallengeCase({
  plan,
  script,
}: {
  plan: BoundChallengePlan;
  script: ChallengeScript;
}): { missing: string[]; written: WrittenChallengeCase } {
  const missing: string[] = [];
  const visuals = new Map(plan.visuals.map((entry) => [entry.id, entry.visual]));

  const nodes = plan.decisions.flatMap((decision) => {
    const scripted = script.decisions.find((item) => item.id === decision.id);

    if (!scripted) {
      missing.push(`decision "${decision.id}"`);
      return [];
    }

    const pairs = decision.choices.flatMap((planned) => {
      const written = scripted.choices.find((item) => item.id === planned.id);

      if (!written) {
        missing.push(`choice "${decision.id}.${planned.id}"`);
        return [];
      }

      return [{ planned, written }];
    });

    const panels = shareReveals(pairs);
    const choices = pairs.map((pair) => assembleChoice({ ...pair, panels }));

    return [
      {
        choices,
        id: decision.id,
        messages: scripted.messages,
        prompt: scripted.prompt,
        visual: decision.visual === null ? null : (visuals.get(decision.visual) ?? null),
      },
    ];
  });

  const endings = plan.endings.flatMap((ending) => {
    const scripted = script.endings.find((item) => item.id === ending.id);

    if (!scripted) {
      missing.push(`ending "${ending.id}"`);
      return [];
    }

    return [{ id: ending.id, outcome: scripted.outcome }];
  });

  return {
    missing,
    written: {
      endings,
      mission: plan.mission,
      nodes,
      panels: plan.panels,
      setting: plan.setting,
      startNodeId: plan.startDecisionId,
      summary: script.summary,
      team: plan.team,
      title: plan.title,
    },
  };
}

export function draftEmptyScript(plan: BoundChallengePlan): ChallengeScript {
  const placeholder = "-";

  return {
    decisions: plan.decisions.map((decision) => ({
      choices: decision.choices.map((choice) => ({
        id: choice.id,
        note: { example: null, text: placeholder },
        panel: null,
        replies: [],
        text: placeholder,
      })),
      id: decision.id,
      messages: [],
      prompt: placeholder,
    })),
    endings: plan.endings.map((ending) => ({ id: ending.id, outcome: placeholder })),
    summary: [],
  };
}
