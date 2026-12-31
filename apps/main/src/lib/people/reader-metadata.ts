import "server-only";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** The same for everyone's page, so it's in the shell a tap opens. A visitor's page has the name. */
export async function getReaderMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "A page's title in its tab: somebody's page about themselves.",
      message: "Profile",
    }),
  };
}
