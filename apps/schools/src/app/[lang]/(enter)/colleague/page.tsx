import { ColleagueDoor } from "@/components/enter/colleague-door";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** The link is a colleague's own, so its address goes to no other site. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { referrer: "no-referrer", title: t("A teacher named you") };
}

export default function ColleaguePage() {
  return <ColleagueDoor />;
}
