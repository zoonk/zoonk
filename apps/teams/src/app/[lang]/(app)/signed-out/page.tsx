import { SignInGate } from "@/components/app/sign-in-gate";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Log in to continue") };
}

/** A company's page for a browser with no session, at that page's own address: `page-routes.ts` answers with this one. */
export default function SignedOutPage() {
  return <SignInGate />;
}
