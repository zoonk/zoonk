import { useExtracted } from "next-intl";

/** What taking a course off the company's list does, the same wherever somebody is asked. */
export function useTakenOffWords(): string {
  const t = useExtracted();

  return t({
    description:
      "Before a course leaves a company's list: whoever began it can finish, and whoever hasn't loses it.",
    message: "Whoever started can finish. It’s gone for everyone else.",
  });
}
