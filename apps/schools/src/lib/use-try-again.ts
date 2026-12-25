import { useEffect, useEffectEvent } from "react";

/** Sends what waits on this device every so often, and as soon as there's a connection. */
export function useTryAgain({ everyMs, send }: { everyMs: number; send: () => Promise<unknown> }) {
  const again = useEffectEvent(() => void send());

  useEffect(() => {
    const onTime = () => again();
    const timer = setInterval(onTime, everyMs);
    globalThis.addEventListener("online", onTime);

    return () => {
      clearInterval(timer);
      globalThis.removeEventListener("online", onTime);
    };
  }, [everyMs]);
}
