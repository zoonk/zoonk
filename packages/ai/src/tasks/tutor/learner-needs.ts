import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { selectPromptVariants } from "../_utils/prompt-variants";

/** `sayings` are the learner's own sentences about how they learn, word for word. */
export type LearnerNeeds = {
  note: string | null;
  sayings: readonly string[];
  variants: readonly string[];
};

export function getLearnerNeedsPrompt({
  needs,
  template,
}: {
  needs?: LearnerNeeds;
  template: string;
}): string {
  if (!needs?.variants.length && !needs?.sayings.length) {
    return "";
  }

  const variants = Object.fromEntries(
    [...template.matchAll(/\{\{#(?<name>\w+)\}\}/gu)].map((match): [string, boolean] => {
      const name = match.groups?.name ?? "";
      return [name, name === "sayings" ? needs.sayings.length > 0 : needs.variants.includes(name)];
    }),
  );

  return selectPromptVariants({ template, variants });
}

export function hasLearnerNeedsLines(needs: LearnerNeeds | undefined): boolean {
  return Boolean(needs?.note) || Boolean(needs?.sayings.length);
}

export function getLearnerNeedsLines(needs: LearnerNeeds | undefined): string[] {
  if (!needs || !hasLearnerNeedsLines(needs)) {
    return [];
  }

  const fields = {
    ...(needs.note ? { NOTE: needs.note } : {}),
    ...(needs.sayings.length > 0
      ? { SAYINGS: needs.sayings.map((saying) => `- ${saying}`).join("\n") }
      : {}),
  };

  return ["<LEARNER_NEEDS>", formatUntrustedInput(fields), "</LEARNER_NEEDS>"];
}
