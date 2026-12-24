import { LinkEnded } from "@/components/join/link-ended";
import { InspectorName } from "@/components/required/inspector-name";
import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { ProofDocument } from "@/components/required/proof-document";
import { StepPage } from "@/components/steps/step-page";
import { INSPECTOR_COOKIE } from "@/lib/inspector-cookie";
import { readInspectorLink, readInspectorVisit } from "@zoonk/core/teams/proof/inspector";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cookies } from "next/headers";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/inspect/[token]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    // The address is a key, so it's never told to a page this one leads to.
    referrer: "no-referrer",
    title: t({
      description: "Title of a file with a company's records of training.",
      message: "Training records",
    }),
  };
}

/** Whoever opens a link says their name first, once in each browser, so a forwarded one says who has it. */
async function Inspection({ params }: Pick<Props, "params">) {
  const [{ token }, jar] = await Promise.all([params, cookies()]);
  const visitId = jar.get(INSPECTOR_COOKIE)?.value;
  const file = visitId ? await readInspectorVisit({ token, visitId }) : null;

  if (file) {
    return (
      <Paper bar={<PrintBar />}>
        <ProofDocument file={file} />
      </Paper>
    );
  }

  const link = await readInspectorLink(token);
  return link ? <InspectorName company={link.company} token={token} /> : <LinkEnded />;
}

export default function InspectionPage({ params }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Inspection params={params} />
    </Suspense>
  );
}
