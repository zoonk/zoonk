import { LinkEnded } from "@/components/join/link-ended";
import { StepPage } from "@/components/steps/step-page";
import { INSPECTOR_COOKIE } from "@/lib/inspector-cookie";
import { getInspectPath } from "@/lib/shown-proof";
import { readInspectorLink, readInspectorVisit } from "@zoonk/core/teams/proof/inspector";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { InspectorName } from "./inspector-name";
import { Paper } from "./paper";
import { PrintBar } from "./print-bar";
import { ProofDocument } from "./proof-document";

type Props = { isWhole: boolean; params: Promise<{ token: string }> };

/** Whoever opens a link says their name first, once in each browser, so a forwarded one says who has it. */
async function Opened({ isWhole, params }: Props) {
  const [{ token }, jar] = await Promise.all([params, cookies()]);
  const visitId = jar.get(INSPECTOR_COOKIE)?.value;
  const file = visitId ? await readInspectorVisit({ token, visitId }) : null;

  if (file) {
    return (
      <Paper bar={<PrintBar />}>
        <ProofDocument
          file={file}
          isWhole={isWhole}
          otherHref={getInspectPath(token, { isWhole: !isWhole })}
        />
      </Paper>
    );
  }

  const link = await readInspectorLink(token);
  return link ? <InspectorName company={link.company} token={token} /> : <LinkEnded />;
}

export function Inspection(props: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Opened {...props} />
    </Suspense>
  );
}
