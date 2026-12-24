import { JoinSchool } from "@/components/enter/join-school";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** What an invitation opens is somebody's, so its address goes to no other site. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { referrer: "no-referrer", title: t("I have a code") };
}

export default function JoinPage() {
  return <JoinSchool />;
}
