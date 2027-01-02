import { useExtracted } from "next-intl";

/** Said once, where somebody asks to join. */
export function useEmailSeen(): (seen: { company: string; email: string }) => string {
  const t = useExtracted();

  return ({ company, email }) =>
    t({
      description:
        "Where somebody asks to join a company's training. {company} is its name, and {email} the one they logged in with.",
      message: "{company} sees the email you log in with: {email}",
      values: { company, email },
    });
}
