import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { ProofDocument } from "@/components/required/proof-document";
import { getMyPlace } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { getInspectorFile } from "@/lib/required-reads";
import { getInspectorTitle } from "@/lib/required-words";
import { getProofFilePath, getProofPath, readProofFile } from "@/lib/shown-proof";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/proof/[[...shown]]">;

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
export default async function ProofPage({ params }: Props) {
  const [{ address }, { shown: parts }] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    params,
  ]);

  const { isWhole, shown } = readProofFile(parts);

  if (!shown) {
    return missing();
  }

  const file = await getInspectorFile(address, shown);

  return (
    <Paper
      back={{ href: getProofPath(address, shown), label: await getInspectorTitle() }}
      bar={<PrintBar />}
    >
      <ProofDocument
        file={file}
        isWhole={isWhole}
        otherHref={getProofFilePath({ company: address, isWhole: !isWhole, shown })}
      />
    </Paper>
  );
}
