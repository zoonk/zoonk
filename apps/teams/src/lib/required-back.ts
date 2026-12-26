import "server-only";
import { type FromPlace, getRequiredPath, readFrom } from "./required-paths";
import { getCheckTitle, getLibraryTitle, getRequiredTitle } from "./required-words";

const PLACES: Record<FromPlace, { getTitle: () => Promise<string>; path: string }> = {
  check: { getTitle: getCheckTitle, path: "/check" },
  library: { getTitle: getLibraryTitle, path: "/library" },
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
  const { getTitle, path } = PLACES[readFrom(query) ?? usual];
  return { href: getRequiredPath(company, path), label: await getTitle() };
}
