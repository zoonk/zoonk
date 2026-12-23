import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { TeamBox } from "./team-box";

const TITLE_ID = "closing-title";

export function SiteClosing({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <Field aria-labelledby={TITLE_ID} tone="blue">
      <div className="st-wrap st-close" data-slot="poster-words">
        <Headline id={TITLE_ID} size="wide">
          {t.rich({
            description:
              "The last question on every page of the teams' site, over the box where a visitor types what their team needs. <em> marks the part on its own line.",
            message: "So, what does <em>your team need?</em>",
            values: { em },
          })}
        </Headline>
        <TeamBox
          currency={currency}
          id="need-again"
          placeholder={t({
            description:
              "An example in an empty box, after “Our team needs”. English here is the language people learn.",
            message: "English for meetings",
          })}
        />
      </div>
    </Field>
  );
}
