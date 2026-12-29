import {
  NOT_FOUND_ICON,
  getNotFoundWords,
} from "@zoonk/learner-web/components/learn/not-found-words";
import { LearnerDocumentLink } from "@zoonk/learner-web/components/learner-document-link";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** An address no company has. Nothing here belongs to anyone, so it leads to where a page is made. */
export async function NoCompany() {
  const [t, { title }] = await Promise.all([getExtracted(), getNotFoundWords()]);

  return (
    <StepScreen
      actions={
        <LearnerDocumentLink href={BRANDS_URL}>
          {t({
            description:
              "On an address where no company has a page: opens the site where a company builds its own.",
            message: "Build an academy for your company",
          })}
        </LearnerDocumentLink>
      }
      mark={<ZoonkLogo className="size-7" />}
      title={
        <span className="flex flex-col gap-4 *:[svg]:size-6">
          {NOT_FOUND_ICON}
          {title}
        </span>
      }
    />
  );
}
