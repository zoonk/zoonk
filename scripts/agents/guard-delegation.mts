import { readFileSync } from "node:fs";

const BUILDING_ROLES = new Set(["implementation", "test"]);
const PLANNING_MODEL = /fable/iu;

const UNNAMED =
  "Name the model in `target.model` (.agents/guides/models.md): a child without one runs on yours, so a Fable lead's lanes would build on Fable.";

const PLANNING_MODEL_BUILDS =
  "Lanes that write, land, fix or port code run on the latest Opus or Astra at high, however big the task and whichever model leads it; Fable plans, debates and reviews (.agents/guides/models.md). If the user asked for this model, dispatch with role `general` and say so in the brief.";

type Delegation = { role?: unknown; target?: { model?: unknown } };

export function blockedReason({ role, target }: Delegation): string | null {
  const model = target?.model;

  if (typeof model !== "string" || model === "") {
    return UNNAMED;
  }

  return typeof role === "string" && BUILDING_ROLES.has(role) && PLANNING_MODEL.test(model)
    ? PLANNING_MODEL_BUILDS
    : null;
}

function readDelegation(): Delegation {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));

  if (typeof input !== "object" || input === null || !("tool_input" in input)) {
    return {};
  }

  const toolInput: unknown = input.tool_input;
  return typeof toolInput === "object" && toolInput !== null ? toolInput : {};
}

if (import.meta.main) {
  const reason = blockedReason(readDelegation());

  if (reason !== null) {
    process.stderr.write(`Blocked by the repository's model rules. ${reason}\n`);
    process.exitCode = 2;
  }
}
