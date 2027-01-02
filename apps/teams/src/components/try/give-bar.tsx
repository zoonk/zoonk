import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { type GivingCompany } from "@/lib/giving-company";
import { NEED_PARAM } from "@/lib/site-paths";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";
import { GiveToCompany } from "./give-it";

export async function GiveBar({
  company,
  isSecond = false,
  need,
}: {
  company: GivingCompany | null;
  isSecond?: boolean;
  need: string;
}) {
  const t = await getExtracted();
  const href = `${NEW_COMPANY_PATH}?${NEED_PARAM}=${encodeURIComponent(need)}`;

  const label = t({
    description:
      "A button. Under a course or a conversation somebody tried before they had an account: it goes to their company.",
    message: "Give it to my team",
  });

  if (company) {
    return (
      <BottomBar>
        <BottomBarActions>
          <GiveToCompany company={company} need={need} />
        </BottomBarActions>
      </BottomBar>
    );
  }

  return (
    <BottomBar>
      <BottomBarActions>
        {isSecond ? (
          <LearnLink className={buttonVariants({ variant: "outline" })} href={href}>
            {label}
          </LearnLink>
        ) : (
          <EnterLink href={href}>{label}</EnterLink>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
