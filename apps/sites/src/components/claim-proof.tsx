"use client";

import { useExtracted } from "next-intl";
import { type Begun, type WebMethod } from "./claim-words";
import { CopyButton } from "./dashboard/copy-button";

export type Proof = Extract<Begun, { status: "proof" }>;

/** One line to copy exactly, such as a DNS record's value. */
function CopyLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-muted-foreground text-sm">{label}</span>
      <div className="bg-muted flex items-start justify-between gap-2 rounded-lg py-2 ps-3 pe-2">
        <code className="min-w-0 py-1 font-mono text-sm break-all">{value}</code>
        <CopyButton value={value} />
      </div>
    </div>
  );
}

/** Where the line goes, then the line itself. */
export function ProofLines({ method, proof }: { method: WebMethod; proof: Proof }) {
  const t = useExtracted();

  const where = {
    dns: t({ description: "Where a DNS TXT record goes: its name.", message: "TXT record name" }),
    file: t({ description: "The address a file must be put at.", message: "Put a file at" }),
    tag: t({ description: "The web page whose code a line goes in.", message: "Page" }),
  }[method];

  const what = {
    dns: t({ description: "What a DNS TXT record holds.", message: "TXT record value" }),
    file: t({ description: "What a file must say, and nothing else.", message: "With this text" }),
    tag: t({
      description: "The line of code that goes in a web page's head, the part before its body.",
      message: "Code for the page’s head",
    }),
  }[method];

  return (
    <div className="flex flex-col gap-5">
      <CopyLine label={where} value={proof.record.name} />
      <CopyLine label={what} value={proof.record.value} />
    </div>
  );
}
