"use client";

import { closeToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { useChange } from "./use-change";

/** Says a setting was saved. The next one takes its place, so several in a row don't pile up. */
export function useSayItSaved(): () => void {
  const t = useExtracted();
  const said = useRef<string | null>(null);

  return () => {
    if (said.current) {
      closeToast(said.current);
    }

    said.current = showSuccessToast(
      t({ description: "[item-status] What someone just changed was saved.", message: "Saved" }),
    );
  };
}

/** The one way a setting saves: as it's pressed, shown at once, and put back by itself when it wasn't saved. */
export function useSettingChange(...rules: Parameters<typeof useChange>) {
  const { change: send, pending } = useChange(...rules);
  const sayItSaved = useSayItSaved();

  const change: typeof send = (request, options) =>
    send(request, {
      ...options,
      onDone: (data) => {
        options?.onDone?.(data);
        sayItSaved();
      },
    });

  return { change, pending };
}
