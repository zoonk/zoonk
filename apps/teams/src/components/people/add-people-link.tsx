import { getCompanyPath } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function AddPeopleLink({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={buttonVariants({ size: "sm", variant: "outline" })}
      href={getCompanyPath(company, "/people/add")}
    >
      <PlusIcon aria-hidden="true" />
      {t("Add people")}
    </LearnLink>
  );
}
