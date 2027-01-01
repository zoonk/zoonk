"use client";

import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Input } from "@zoonk/ui/components/input";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { safeAsync } from "@zoonk/utils/error";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { isApplyAddress, toWebAddress } from "../../jobs/web-address";
import { OwnSources } from "../../material/own-sources";
import { useMaterial } from "../../material/use-material";
import { useDraftPrice } from "./draft-price";
import { DraftingProblemLine } from "./drafting-problem";
import { DraftingWait } from "./drafting-wait";
import { type DraftPlace, useDrafting } from "./use-drafting";

/** One lesson from whatever the company has: links, files, pictures and its own sources, in any mix. */
export function FromMaterial({ isFree, place }: { isFree: boolean; place: DraftPlace }) {
  const t = useExtracted();
  const price = useDraftPrice({ cents: BRAND_PRICES.draftFromMaterialAi, isFree });
  const { ask, reset, state } = useDrafting();
  const material = useMaterial({ readsSites: false, use: "product" });
  const readFiles = useReadableFiles();
  const [url, setUrl] = useState("");
  const [sending, startSending] = useTransition();
  const typed = isApplyAddress(url) ? { kind: "address" as const, url: toWebAddress(url) } : null;

  if (state.phase !== "idle" && state.phase !== "failed") {
    return <DraftingWait state={state} />;
  }

  const addFiles = (files: readonly File[]) =>
    material.add(readFiles(files).map((file) => ({ file, kind: "file" })));

  const canAsk = typed !== null || (material.chips.length > 0 && url.trim() === "");

  function addTyped() {
    if (typed) {
      material.add([typed]);
      setUrl("");
    }
  }

  function send() {
    startSending(async () => {
      const { data: sent } = await safeAsync(() => material.send(typed ? [typed] : []));
      setUrl("");

      if (sent) {
        ask({ ...place, ...sent, kind: "material" });
      }
    });
  }

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();

        if (canAsk && !sending) {
          send();
        }
      }}
    >
      <div
        className="flex flex-col gap-6"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          addFiles([...event.dataTransfer.files]);
        }}
      >
        <div className="flex flex-col gap-3">
          {material.chips.length > 0 && (
            <AttachedChips
              items={material.chips}
              onRemove={sending ? undefined : material.remove}
            />
          )}
          <div className="flex gap-2">
            <Input
              aria-label={t("Address of a page")}
              autoCapitalize="none"
              autoComplete="off"
              autoFocus
              className="flex-1"
              inputMode="url"
              onChange={(event) => {
                reset();
                setUrl(event.target.value);
              }}
              placeholder={t({
                description: "Example of the address of a company's help page.",
                message: "help.yoursite.com/send-an-invoice",
              })}
              readOnly={sending}
              spellCheck={false}
              value={url}
            />
            {typed && (
              <Button disabled={sending} onClick={addTyped} type="button" variant="outline">
                {t({
                  description: "Adds one more link to what a lesson is written from.",
                  message: "Add another",
                })}
              </Button>
            )}
          </div>
          <FileButton
            accept={SOURCE_UPLOAD_ACCEPT}
            className="self-start"
            multiple
            onChange={(event) => {
              reset();
              addFiles(takeFiles(event.target));
            }}
          >
            <PaperclipIcon aria-hidden="true" />
            {t("Add files or pictures")}
          </FileButton>
          {state.phase === "failed" && (
            <DraftingProblemLine from="material" problem={state.problem} said={state.said} />
          )}
        </div>
        <OwnSources
          onPick={(source) => material.add([{ kind: "source", source }])}
          picked={material.sourceIds}
        />
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={sending} disabled={!canAsk} type="submit">
            {t({
              description:
                "Has our AI make the draft of a lesson. {price} is an estimate, such as “About $0.10”, or “Free”.",
              message: "Make a draft · {price}",
              values: { price },
            })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </form>
  );
}
