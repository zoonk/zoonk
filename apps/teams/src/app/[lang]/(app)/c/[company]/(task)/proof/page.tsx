import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { ProofDocument } from "@/components/required/proof-document";
import { getMyPlace } from "@/lib/my-company";
import { getInspectorFile } from "@/lib/required-reads";
import { getInspectorTitle } from "@/lib/required-words";
import { getProofPath, readShown } from "@/lib/shown-proof";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/proof">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Title of a file with a company's records of training.",
      message: "Training records",
    }),
  };
}

async function Proof({ params, searchParams }: Props) {
  const [{ address }, query] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    searchParams,
  ]);

  const shown = readShown(query);
  const file = await getInspectorFile(address, shown);

  return (
    <Paper
      back={{ href: getProofPath(address, shown), label: await getInspectorTitle() }}
      bar={<PrintBar />}
    >
      <ProofDocument file={file} />
    </Paper>
  );
}

export default function ProofPage(props: Props) {
  return (
    <Suspense fallback={null}>
      <Proof {...props} />
    </Suspense>
  );
}
