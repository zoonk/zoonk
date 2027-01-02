import { CardSignIn } from "@/components/enter/card-sign-in";
import { NumbersSkeleton } from "@/components/enter/numbers-skeleton";
import { getAccount } from "@/lib/signed-in-person";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

/** What a card opens signs a child in, so its address goes to no other site. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { referrer: "no-referrer", title: t("Use my card") };
}

async function Card() {
  const account = await getAccount();
  return <CardSignIn adult={account?.name ?? null} />;
}

export default function CardPage() {
  return (
    <Suspense fallback={<NumbersSkeleton />}>
      <Card />
    </Suspense>
  );
}
