import { type CurrentSchool } from "@/lib/current-school";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Whoever keeps the school's people, its families or its staff has somebody to add. */
export const canAddAnyone = ({ areas }: Pick<CurrentSchool, "areas">) =>
  areas.people === "change" || areas.contacts === "change" || areas.roles === "change";

/** The way to add somebody, the same by every title of the school's people. */
export function AddLink({ href = "/people/add" }: { href?: string }) {
  const t = useExtracted();

  return (
    <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href={href}>
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t({ description: "On a button. Asks who to add to a school.", message: "Add" })}
    </LearnLink>
  );
}
