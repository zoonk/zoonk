import { DISCLOSURE_LINK_CLASS } from "@/components/public/help-link";
import { PublicQuestions } from "@/components/public/public-questions";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type MarketingQuestion } from "./pages/shared-questions";

/** A feature's or a solution's three questions, the first one open; one about prices or the app links to it. */
export async function MarketingQuestions({
  questions,
}: {
  questions: readonly MarketingQuestion[];
}) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const space = getSentenceSpace(locale);

  return (
    <PublicQuestions id="questions-title">
      {questions.map((item, index) => (
        <Disclosure key={item.id} open={index === 0} summary={item.question}>
          <p>
            {item.answer}
            {item.more && (
              <>
                {space}
                <Link className={DISCLOSURE_LINK_CLASS} href={`/${item.more}`}>
                  {item.more === "pricing" ? t("See prices") : t("Get the app")}
                </Link>
              </>
            )}
          </p>
        </Disclosure>
      ))}
    </PublicQuestions>
  );
}
