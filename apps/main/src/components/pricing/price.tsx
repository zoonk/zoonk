import { type PriceWords } from "./price-words";

/** A price as long as "119,000" is set smaller, so it stays on the card's one line. */
const LONG_PRICE = 6;

/** A formatted amount split around its number, so the currency sign can sit small beside it. */
function splitPrice(text: string) {
  const match =
    /^(?<before>\D*?)\s*(?<number>\d[\d.,\s\u00A0\u202F']*\d|\d)\s*(?<after>\D*)$/u.exec(text);

  return {
    after: match?.groups?.after ?? "",
    before: match?.groups?.before ?? "",
    number: match?.groups?.number ?? text,
  };
}

/** A price set large, its currency sign small beside it. */
export function Price({ amount, note, per }: PriceWords) {
  const { after, before, number } = splitPrice(amount);

  return (
    <p className="st-price" data-long={number.length >= LONG_PRICE || undefined}>
      <span className="sr-only">{amount}</span>
      <span aria-hidden="true" className="st-price-amount">
        {before && <i>{before}</i>}
        <b>{number}</b>
        {after && <i>{after}</i>}
      </span>
      {per && (
        <span className="st-price-per">
          {per}
          {note && <span className="block">{note}</span>}
        </span>
      )}
    </p>
  );
}
