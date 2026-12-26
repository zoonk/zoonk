import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { ProofDocument } from "@/components/required/proof-document";
import { getMyPlace } from "@/lib/my-company";
import { getInspectorFile } from "@/lib/required-reads";
import { getInspectorTitle } from "@/lib/required-words";
import { getProofPath, readShown } from "@/lib/shown-proof";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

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

/** It waits in its layout's place, with who may open it, so both come at once. */
export default async function ProofPage({ params, searchParams }: Props) {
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
