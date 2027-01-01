import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    // The address is a key, so it's never told to a page this one leads to.
    referrer: "no-referrer",
    title: t({
      description: "Title of a file with a company's records of training.",
      message: "Training records",
    }),
  };
}

export default function InspectLayout({ children }: LayoutProps<"/[lang]/inspect/[token]">) {
  return children;
}
