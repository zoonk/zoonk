import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { findBestPaidExam } from "@zoonk/core/exams/page/find-best-paid-exam";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CostSection } from "../cost-section";
import { PaySection } from "../pay-section";
import { getShownPay } from "../shown-pay";

/** What Plus costs, beside what a real exam's job pays when we have one in the market's currency. */
export async function ExamCost({ flip }: { flip: boolean }) {
  const [language, { currency }] = await Promise.all([getAppLocale(), getExampleSet()]);
  const paid = await findBestPaidExam({ currency: currency.toUpperCase(), language });
  const pay = paid && (await getShownPay({ exam: paid.exam, locale: language }));

  return pay ? (
    <PaySection exam={paid.title} examHref={getCourseHref(paid)} flip={flip} pay={pay} />
  ) : (
    <CostSection flip={flip} />
  );
}
