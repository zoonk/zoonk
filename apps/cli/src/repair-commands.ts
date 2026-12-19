import { type Command, type CommandSpec, type Options } from "./args.ts";
import { usageError } from "./errors.ts";

export function languagePlanSizeRepair(args: string[], { apply, graph }: Options): Command {
  const [planId, ...rest] = args;
  const named = planId !== undefined || graph !== undefined;

  if (rest.length > 0 || (named && (!planId || !graph))) {
    throw usageError(
      "A plan id goes with --graph <languageSkillGraphId>, the graph to size it from: pnpm zoonk staff repair-language-plan-sizes <planId> --graph <languageSkillGraphId> [--apply]",
    );
  }

  return {
    apply: apply === true,
    ...(planId && graph && { body: { plan: { graphId: graph, id: planId } } }),
    name: "repair",
    path: "/staff/language-plan-size-repair",
  };
}

/** A repair of every goal it lists, or of the one goal named. */
export function goalRepair(command: string, path: string): CommandSpec["build"] {
  return (args, { apply }) => {
    const [goalId, ...rest] = args;

    if (rest.length > 0) {
      throw usageError(`Name at most one goal: pnpm zoonk ${command} [goalId] [--apply]`);
    }

    return { apply: apply === true, ...(goalId && { body: { goalId } }), name: "repair", path };
  };
}
