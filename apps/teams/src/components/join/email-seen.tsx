import { useExtracted } from "next-intl";

/** Said once, where somebody asks to join. */
export function EmailSeen({ company, email }: { company: string; email: string }) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm wrap-anywhere">
      {t({
        description:
          "Where somebody asks to join a company's training. {company} is its name, and {email} the one they logged in with.",
        message: "{company} sees the email you log in with: {email}",
        values: { company, email },
      })}
    </p>
  );
}
