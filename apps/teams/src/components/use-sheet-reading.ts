import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";

/** A sheet that opens at the press and reads meanwhile. It closes, and says so, when that didn't work. */
export function useSheetReading<Read>(reading: Promise<Read | null>) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(true);
  const [read, setRead] = useState<Read | null>(null);

  const settle = useEffectEvent((answer: Read | null) => {
    setRead(answer);

    if (!answer) {
      setIsOpen(false);
      showErrorToast(t("Something went wrong. Try again."));
    }
  });

  useEffect(() => {
    void reading.then(settle);
  }, [reading]);

  return { isOpen, read, setIsOpen, setRead };
}
