import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { ProofDocument } from "@/components/required/proof-document";
import { getMyPlace } from "@/lib/my-company";
import { getInspectorFile } from "@/lib/required-reads";
import { getProofPath, readShown } from "@/lib/shown-proof";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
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
  const [t, { address }, query] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "required" }),
    searchParams,
  ]);

  const shown = readShown(query);
  const file = await getInspectorFile(address, shown);

  return (
    <Paper
      bar={
        <PrintBar
          back={
            <LearnLink
              className={buttonVariants({ size: "xl", variant: "outline" })}
              href={getProofPath(address, shown)}
            >
              {t("Back")}
            </LearnLink>
          }
        />
      }
    >
      <ProofDocument file={file} isWhole />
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
