import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function getTestOutMetadata(): Promise<Metadata> {
  const t = await getExtracted("stepKinds");

  return {
    robots: { follow: false, index: false },
    title: t({
      description: "[step-kind] A test-out page's title in the browser.",
      message: "Test",
    }),
  };
}
