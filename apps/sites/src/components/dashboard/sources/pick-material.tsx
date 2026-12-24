"use client";

import { useExtracted } from "next-intl";
import { AddressField } from "./address-field";
import { FileDrop } from "./file-drop";
import { type Material } from "./send-document";

const EXAMPLE = "help.example.com";

/** An address to read, or a file dropped or chosen. */
export function PickMaterial({ onPick }: { onPick: (material: Material) => void }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-8">
      <AddressField
        action={t({
          description: "[navigation-action] Goes to the next step of adding a document.",
          message: "Next",
        })}
        example={EXAMPLE}
        label={t("Website, help center or GitHub folder")}
        onAddress={(url) => onPick({ kind: "address", url })}
      />
      <FileDrop onPick={onPick} />
    </div>
  );
}
