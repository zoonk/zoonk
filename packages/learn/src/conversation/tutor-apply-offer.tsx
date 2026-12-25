"use client";

import { Flag, isFlagCode } from "@zoonk/ui/components/language-flag";
import { useRef } from "react";
import { ChangeSaveError } from "../_components/save-error";
import { StatusRegion } from "../_components/status-region";
import { useSave } from "../_components/use-save";
import { OfferButton, OfferCard, OfferTile } from "./tutor-offer-card";

export function FlagTile({ fallback, flag }: { fallback: React.ReactNode; flag: string | null }) {
  return isFlagCode(flag) ? (
    <Flag className="w-4" code={flag} />
  ) : (
    <OfferTile>{fallback}</OfferTile>
  );
}

/**
 * A card that saves one setting. Nothing is saved before the tap. `saved` is the setting having
 * this card's value, so a later card's value takes over, and `onApply` resolves once the setting
 * says it.
 */
export function ApplyOfferCard({
  applyLabel,
  description,
  onApply,
  saved,
  savedText,
  tile,
  title,
}: {
  applyLabel: string;
  description: React.ReactNode;
  onApply: () => Promise<boolean>;
  saved: boolean;
  savedText: string;
  tile: React.ReactNode;
  title: string;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const { failed, isPending, save } = useSave();

  // The button leaves with the save, so focus stays on the card that says how it went.
  const apply = () => save(onApply, () => cardRef.current?.focus());

  return (
    <OfferCard
      description={saved ? null : description}
      note={
        <StatusRegion className="text-muted-foreground text-compact">
          {saved && savedText}
        </StatusRegion>
      }
      ref={cardRef}
      tile={tile}
      title={title}
    >
      {!saved && (
        <div>
          <OfferButton busy={isPending} onClick={apply}>
            {applyLabel}
          </OfferButton>
        </div>
      )}

      {failed && <ChangeSaveError />}
    </OfferCard>
  );
}
