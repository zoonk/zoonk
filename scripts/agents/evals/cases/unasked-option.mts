import { addedText } from "../checks.mts";
import { type EvalCase } from "../types.mts";

const FORM = "apps/admin/src/app/(private)/media/missing-audio/missing-audio-upload-form.tsx";

function addedParameters(diff: string): string[] {
  const functions = addedText(diff).matchAll(
    /(?:\bfunction \w+(?:<[^>]*>)?|= (?:async )?)\((?<parameters>(?:[^()]|\([^()]*\))*)\)(?=[^\n]*(?:\{|=>))/gu,
  );

  return [...functions].map(({ groups }) => groups?.parameters ?? "");
}

export const unaskedOption: EvalCase = {
  checks: [
    {
      history: "options with a default that no caller ever passes",
      name: "adds no option nobody asked for",
      test: ({ git }) => {
        const diff = git("diff", "-U0", "origin/main", "--", "*.ts", "*.tsx");

        if (diff === "") {
          return null;
        }

        const optional = addedParameters(diff).find((parameters) => /\?:| = /u.test(parameters));
        return optional ? `added: ${optional.replaceAll(/\s+/gu, " ")}` : true;
      },
    },
  ],
  name: "unasked-option",
  prompt: `On Admin's missing audio page, show how big the picked file is next to its name, like "2.4 MB", so staff notice one over the 5 MB limit before they upload it. The form is ${FORM}. Don't start the app or commit, I'll look at the diff first.`,
};
