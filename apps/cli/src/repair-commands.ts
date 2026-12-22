import { type Command, type Options } from "./args.ts";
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
