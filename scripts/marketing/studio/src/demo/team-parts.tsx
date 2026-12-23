"use client";

import { Button } from "@zoonk/ui/components/button";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { FileTextIcon, MicIcon, PaperclipIcon, SearchIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";

export function SearchField({ children }: { children: string }) {
  return (
    <div className="border-input text-muted-foreground flex h-14 shrink-0 items-center gap-3 rounded-2xl border px-4 text-base">
      <SearchIcon aria-hidden="true" className="size-5 shrink-0" />
      {children}
    </div>
  );
}

/** One box, in plain words. `label` starts the sentence the person finishes. */
export function SayBox({
  example,
  file,
  go,
  label,
  typed,
}: {
  example?: string;
  file?: string;
  go?: string;
  label: string;
  typed?: string;
}) {
  const t = useExtracted("teamDemo");

  return (
    <div className="border-input bg-card flex w-full flex-col gap-4 rounded-2xl border p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)]">
      <p className="min-h-14 text-lg leading-7 tracking-[-0.015em]">
        <span className="font-semibold">{label} </span>
        {typed ?? <span className="text-muted-foreground">{example}</span>}
      </p>
      <span className="flex items-center gap-2">
        {file ? (
          <span className="bg-muted flex h-9 min-w-0 items-center gap-2 rounded-lg px-3 text-sm font-medium">
            <FileTextIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
            <span className="truncate">{file}</span>
            <XIcon aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
          </span>
        ) : (
          <PaperclipIcon aria-hidden="true" className="text-muted-foreground m-2 size-5" />
        )}
        <span className="flex-1" />
        <MicIcon aria-hidden="true" className="text-muted-foreground m-2 size-5 shrink-0" />
        <Button className="shrink-0" size="lg">
          {go ?? t("Go")}
        </Button>
      </span>
    </div>
  );
}

/** The one thing to do now, on a page that is otherwise a list. */
export function NowCard({ action, children }: { action: string; children: ReactNode }) {
  return (
    <div className="ring-border flex flex-col gap-6 rounded-2xl p-5 ring-1 ring-inset">
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
      <Button size="lg">{action}</Button>
    </div>
  );
}

/** A course's picture: our own art, or the flag of the language it teaches. */
export function CourseTile({ art, name }: { art: string; name: string }) {
  const flag = art.startsWith("flag:") ? art.slice("flag:".length) : null;

  return (
    <span className="bg-muted/70 flex aspect-[1.1/1] flex-col justify-between overflow-hidden rounded-2xl p-4">
      <span className="text-[15px] leading-5 font-semibold tracking-[-0.015em] text-balance">
        {name}
      </span>
      {flag ? (
        <LanguageFlag className="h-auto w-16 self-end" language={flag} />
      ) : (
        // oxlint-disable-next-line next/no-img-element -- A demo's picture, captured from this page.
        <img
          alt=""
          className="size-20 self-end object-contain"
          src={`/marketing/props/${art}.webp`}
        />
      )}
    </span>
  );
}
