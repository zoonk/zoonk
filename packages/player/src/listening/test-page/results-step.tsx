"use client";

import { Button } from "@zoonk/ui/components/button";
import { CheckIcon, CopyIcon, DownloadIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { COPY } from "./copy";
import { type ListeningSession } from "./listening-session";
import { type TestResult } from "./test-result";

function report({
  name,
  results,
  session,
}: {
  name: string;
  results: readonly TestResult[];
  session: ListeningSession;
}): string {
  return JSON.stringify(
    {
      device: navigator.userAgent,
      instrument: name,
      microphone: session.microphone,
      results,
      right: `${results.filter((result) => result.isGood).length} of ${results.length}`,
      sampleRate: session.sampleRate,
    },
    null,
    2,
  );
}

const KEEP_FILE_MS = 60 * 1000;

function saveFile({ blob, name }: { blob: Blob; name: string }) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FILE_MS);
}

function ResultRow({ result }: { result: TestResult }) {
  return (
    <li className="flex items-start gap-3 py-3">
      {result.isGood ? (
        <CheckIcon aria-label="Right" className="text-success mt-0.5 size-5 shrink-0" />
      ) : (
        <XIcon aria-label="Not right" className="text-destructive mt-0.5 size-5 shrink-0" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{result.asked}</span>
        <span className="text-muted-foreground block text-sm wrap-break-word">{result.heard}</span>
      </span>
      {result.seconds !== null && (
        <span className="text-muted-foreground text-sm tabular-nums">
          {`${result.seconds.toFixed(1)} s`}
        </span>
      )}
    </li>
  );
}

export function ResultsStep({
  name,
  onAgain,
  results,
  session,
}: {
  name: string;
  onAgain: () => void;
  results: readonly TestResult[];
  session: ListeningSession;
}) {
  const [copied, setCopied] = useState(false);
  const text = report({ name, results, session });

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };

  const save = () =>
    saveFile({ blob: session.recording(), name: `${name.toLowerCase().replaceAll(" ", "-")}.wav` });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tabular-nums">
        {`${COPY.results}: ${results.filter((result) => result.isGood).length} / ${results.length}`}
      </h1>

      <div className="flex flex-wrap gap-3">
        <Button onClick={copy}>
          <CopyIcon aria-hidden="true" />
          {copied ? COPY.copied : COPY.copy}
        </Button>
        <Button onClick={save} variant="outline">
          <DownloadIcon aria-hidden="true" />
          {COPY.save}
        </Button>
        <Button onClick={onAgain} variant="ghost">
          {COPY.again}
        </Button>
      </div>

      <ul className="divide-y" data-report={text}>
        {results.map((result) => (
          <ResultRow key={`${result.asked}-${result.askedAt}`} result={result} />
        ))}
      </ul>
    </div>
  );
}
