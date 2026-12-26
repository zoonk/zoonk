import { type OfficialText } from "../../requirement-contract";

/** The same article in Great Britain's regulations and in Northern Ireland's, which copy each other's numbers. */
export function inBoth(british: OfficialText, northernIrish: OfficialText) {
  return (...articles: readonly string[]) =>
    articles.flatMap((article) =>
      [british, northernIrish].map(({ id }) => ({ article, text: id })),
    );
}
