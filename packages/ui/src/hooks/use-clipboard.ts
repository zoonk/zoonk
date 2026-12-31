import { useCallback, useEffect, useState } from "react";

const COPIED_TIMEOUT_MS = 2000;

export function useClipboard() {
  const [copiedAt, setCopiedAt] = useState(0);

  useEffect(() => {
    if (copiedAt === 0) {
      return;
    }

    const timer = setTimeout(() => setCopiedAt(0), COPIED_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [copiedAt]);

  /** False when the browser refused, which whoever pressed has to hear. */
  const copy = useCallback(async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return false;
    }

    setCopiedAt(Date.now());
    return true;
  }, []);

  return { copy, isCopied: copiedAt > 0 };
}
