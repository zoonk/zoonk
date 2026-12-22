import { DISCLOSURE_LINK_CLASS, PublicDisclosure } from "@/components/public/public-disclosure";
import { PublicQuestions } from "@/components/public/public-questions";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type MarketingQuestion } from "./pages/shared-questions";

/** A feature's or a solution's three questions, the first one open; one about prices links to them. */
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
        <PublicDisclosure key={item.id} open={index === 0} summary={item.question}>
          <p>
            {item.answer}
            {item.pricing && (
              <>
                {space}
                <Link className={DISCLOSURE_LINK_CLASS} href="/pricing">
                  {t("See prices")}
                </Link>
              </>
            )}
          </p>
        </PublicDisclosure>
      ))}
    </PublicQuestions>
  );
}
