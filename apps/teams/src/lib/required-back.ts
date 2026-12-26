import "server-only";
import {
  type FromPlace,
  getLawsPath,
  getRequiredPath,
  readFrom,
  readPlaceParam,
} from "./required-paths";
import { getLawsTitle, getRequiredTitle } from "./required-words";

const PLACES: Record<FromPlace, { getTitle: () => Promise<string>; path: string }> = {
  laws: { getTitle: getLawsTitle, path: "/laws" },
  required: { getTitle: getRequiredTitle, path: "" },
};

/** To the list a law was opened from. `usual` is where an address with none leads. */
export async function getRequiredBack({
  company,
  query,
  usual,
}: {
  company: string;
  query: Record<string, string[] | string | undefined>;
  usual: FromPlace;
}): Promise<{ href: string; label: string }> {
  const from = readFrom(query) ?? usual;
  const { getTitle, path } = PLACES[from];
  const place = from === "laws" ? readPlaceParam(query) : null;

  return {
    href: place ? getLawsPath(company, place) : getRequiredPath(company, path),
    label: await getTitle(),
  };
}
