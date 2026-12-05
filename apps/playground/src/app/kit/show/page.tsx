import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readParam } from "../../_utils/gallery-params";
import { KitSpecimen } from "../_specimens/kit-specimen";
import { parseKit } from "../_utils";

export const metadata: Metadata = { title: "Screen kit" };

async function Show({ searchParams }: Pick<PageProps<"/kit/show">, "searchParams">) {
  const params = await searchParams;
  const selection = readParam(params.piece) ? parseKit(params) : null;

  if (!selection) {
    notFound();
  }

  return (
    <NextIntlClientProvider>
      <KitSpecimen piece={selection.piece.id} state={selection.state} />
    </NextIntlClientProvider>
  );
}

export default function KitShowPage({ searchParams }: PageProps<"/kit/show">) {
  return (
    <Suspense>
      <Show searchParams={searchParams} />
    </Suspense>
  );
}
