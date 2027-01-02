import { EmailSignIn } from "@/components/enter/email-sign-in";
import { NumbersSkeleton } from "@/components/enter/numbers-skeleton";
import { getAccount } from "@/lib/signed-in-person";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Use my email") };
}

async function Email() {
  const account = await getAccount();
  return <EmailSignIn adult={account?.name ?? null} />;
}

export default function EmailPage() {
  return (
    <Suspense fallback={<NumbersSkeleton />}>
      <Email />
    </Suspense>
  );
}
