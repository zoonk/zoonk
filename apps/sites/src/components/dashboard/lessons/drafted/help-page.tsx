"use client";

import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Field } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { isApplyAddress, toShownAddress, toWebAddress } from "../../jobs/web-address";
import { useDraftPrice } from "./draft-price";
import { DraftingProblemLine } from "./drafting-problem";
import { DraftingWait } from "./drafting-wait";
import { type DraftPlace, useDrafting } from "./use-drafting";

/** Turns a help page's pictures and steps into a draft, or says why it can't and offers to film. */
export function HelpPage({
  isFree,
  onFilm,
  place,
}: {
  isFree: boolean;
  onFilm: () => void;
  place: DraftPlace;
}) {
  const t = useExtracted();
  const price = useDraftPrice({ cents: BRAND_PRICES.draftFromPageAi, isFree });
  const { ask, reset, state } = useDrafting();
  const [url, setUrl] = useState("");

  if (state.phase !== "idle" && state.phase !== "failed") {
    return <DraftingWait address={toShownAddress(url)} state={state} />;
  }

  const problem = state.phase === "failed" ? state.problem : null;
  const hasNothingToShow = problem === "noPictures" || problem === "noSteps";
  const canAsk = isApplyAddress(url) && !hasNothingToShow;

  function send() {
    if (canAsk) {
      ask({ ...place, kind: "page", url: toWebAddress(url) });
    }
  }

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <Field data-invalid={problem !== null || undefined}>
        <Input
          aria-invalid={problem !== null || undefined}
          aria-label={t("Address of the help page")}
          autoCapitalize="none"
          autoComplete="off"
          autoFocus
          inputMode="url"
          onChange={(event) => {
            reset();
            setUrl(event.target.value);
          }}
          placeholder={t({
            description: "Example of the address of a company's help page.",
            message: "help.yoursite.com/send-an-invoice",
          })}
          spellCheck={false}
          value={url}
        />
        {problem && <DraftingProblemLine from="page" problem={problem} />}
      </Field>
      <BottomBar>
        <BottomBarActions>
          {hasNothingToShow ? (
            <Button onClick={onFilm}>{t("Film it once")}</Button>
          ) : (
            <EnterButton disabled={!canAsk} type="submit">
              {t({
                description:
                  "Has our AI make the draft of a lesson. {price} is an estimate, such as “About $0.10”, or “Free”.",
                message: "Make a draft · {price}",
                values: { price },
              })}
            </EnterButton>
          )}
        </BottomBarActions>
      </BottomBar>
    </form>
  );
}
