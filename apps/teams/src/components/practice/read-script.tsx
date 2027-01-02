import { getSituationPagePath } from "@/lib/practice-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ScrollTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Under somebody to practice with: all that's written about them, which is changed there too. */
export function ReadScript({ company, situationId }: { company: string; situationId: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={buttonVariants({ variant: "outline" })}
      href={`${getSituationPagePath({ company, situationId })}/edit`}
    >
      <ScrollTextIcon aria-hidden="true" />
      {t({
        description:
          "A button under an invented person people practice with. Opens everything written about them, such as what they want and what they don't say, where it's changed too.",
        message: "Read the script",
      })}
    </LearnLink>
  );
}
