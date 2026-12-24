import { useExtracted } from "next-intl";

type Who = "everyone" | "nobody" | "someGroups";

export function useWhoWords(): Record<Who, string> {
  const t = useExtracted();

  return {
    everyone: t({ description: "Who at a company may do something.", message: "Everyone" }),
    nobody: t({ description: "Who at a company may do something.", message: "Nobody" }),
    someGroups: t({ description: "Who at a company may do something.", message: "Some teams" }),
  };
}

/** The setting's name, on its page and on every row that opens it. */
export function useWhoTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "Setting: who at a company may learn any subject they pick, on the company's plan.",
    message: "Who can learn anything they want",
  });
}
