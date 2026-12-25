import { useEffect } from "react";

const RINGING_OR_ANSWERED = new Set(["connecting", "live"]);

/**
 * Asks for nothing where a call's lines go, so the first one finds its server up: once while the phone rings and
 * once when it's answered. A line 18 s later reached the server asked first 26 times in 35, and one of the two 31
 * times (Vercel's logs, 25 Dec 2026), since everybody is moved to another server about once a minute.
 */
export function useWokenLines({ address, phase }: { address: string | null; phase: string }) {
  useEffect(() => {
    if (address && RINGING_OR_ANSWERED.has(phase)) {
      // oxlint-disable-next-line zoonk/no-silent-catch -- Without it the first line only takes longer.
      void fetch(address).catch(() => null);
    }
  }, [address, phase]);
}
