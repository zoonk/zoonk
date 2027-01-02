import { LinkedMessage } from "@/components/family/linked-message";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** What a phone's preview draws: whose app it is, and nothing of anybody's child. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    referrer: "no-referrer",
    title: t({
      description: "The title of the page a school's message opens. It says nothing of the child.",
      message: "A message from your school",
    }),
  };
}

export default function MessagePage() {
  return <LinkedMessage />;
}
