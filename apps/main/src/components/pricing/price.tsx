import { SitePrice } from "@zoonk/ui/components/site-prices";
import { type PriceWords } from "./price-words";

/** A price as long as "119,000" is set smaller, so it stays on the card's one line. */
const LONG_PRICE = 6;

/** A formatted amount split around its number, so the currency sign can sit small beside it. */
export function splitPrice(text: string) {
  const match =
    /^(?<before>\D*?)\s*(?<number>\d[\d.,\s\u00A0\u202F']*\d|\d)\s*(?<after>\D*)$/u.exec(text);

  const number = match?.groups?.number ?? text;

  return {
    after: match?.groups?.after ?? "",
    before: match?.groups?.before ?? "",
    isLong: number.length >= LONG_PRICE,
    number,
  };
}

export function Price({ amount, note, per }: PriceWords) {
  const { after, before, isLong, number } = splitPrice(amount);

  return (
    <SitePrice
      isLong={isLong}
      per={
        per && (
          <>
            {per}
            {note && <span className="block">{note}</span>}
          </>
        )
      }
    >
      <span className="sr-only">{amount}</span>
      {before && <i aria-hidden="true">{before}</i>}
      <b aria-hidden="true">{number}</b>
      {after && <i aria-hidden="true">{after}</i>}
    </SitePrice>
  );
}
