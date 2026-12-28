"use client";

import { showErrorToast } from "@zoonk/ui/components/toast";
import { type OnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { type ReactNode, useState } from "react";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useCountOf } from "../_utils/count-of";
import { MissionsRing } from "../buddies/missions-ring";

export type MissionSheetProps = { onOpenChange: (open: boolean) => void; open: boolean };

/**
 * A mission of a few steps: whose it is inside its ring, the next step by name, and its sheet, whose
 * code comes with the press, or before it from a pointer or the keyboard on its way.
 */
export function MissionSheetRow<Sheet>({
  art,
  children,
  done,
  next,
  sheet,
  title,
  total,
}: {
  art: ReactNode;
  children: (sheet: Sheet, props: MissionSheetProps) => ReactNode;
  done: number;
  next: string | null;
  sheet: OnDemand<Sheet>;
  title: string;
  total: number;
}) {
  const t = useExtracted();
  const countOf = useCountOf();
  const [loaded, setLoaded] = useState<{ sheet: Sheet } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const press = async () => {
    setBusy(true);
    const code = await sheet.load();
    setBusy(false);

    if (code) {
      setLoaded({ sheet: code });
      setOpen(true);
    } else {
      showErrorToast(t("We couldn’t open this step. Try again."));
    }
  };

  return (
    <>
      <ListRowButton
        aria-busy={busy || undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => void press()}
        onFocus={() => void sheet.load()}
        onPointerEnter={() => void sheet.load()}
      >
        <ListRowLeading>
          <MissionsRing className="size-9 shrink-0" missions={{ done, total }} moment={false}>
            {art}
          </MissionsRing>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="text-base">{title}</ListRowTitle>
            {next && (
              <ListRowDescription className="text-sm">
                {t("Next: {step}", { step: next })}
              </ListRowDescription>
            )}
          </ListRowContent>
          <ListRowTrailing className="font-mono tabular-nums">
            {countOf(done, total)}
          </ListRowTrailing>
        </ListRowBody>
      </ListRowButton>

      {loaded && children(loaded.sheet, { onOpenChange: setOpen, open })}
    </>
  );
}
