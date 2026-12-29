import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** An address no company has. Nothing here belongs to anyone, so it leads to where a page is made. */
export async function NoCompany() {
  const [t, { title }] = await Promise.all([getExtracted(), getNotFoundWords()]);

  return (
    <StepScreen
      actions={
        <EnterLink className="grow lg:grow-0" href={BRANDS_URL} link={DocumentLink} size="lg">
          {t({
            description:
              "On an address where no company has a page: opens the site where a company builds its own.",
            message: "Build an academy for your company",
          })}
        </EnterLink>
      }
      mark={<ZoonkLogo className="size-7" />}
      title={title}
    />
  );
}
