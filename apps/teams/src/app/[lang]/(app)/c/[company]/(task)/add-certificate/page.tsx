import { FreshVisit } from "@/components/app/fresh-visit";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { AddCertificate } from "@/components/required/add-certificate";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/add-certificate">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Title of a page to send a certificate from another school.",
      message: "Your certificate",
    }),
  };
}

async function Add({ params }: Pick<Props, "params">) {
  const { company } = await params;

  return (
    <FreshVisit>
      <AddCertificate company={company} />
    </FreshVisit>
  );
}

export default function AddCertificatePage({ params }: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Add params={params} />
    </Suspense>
  );
}
