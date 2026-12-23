"use client";

import { deviceStorage, subscribeToDeviceStorage } from "@zoonk/learn/_utils/device-storage";
import { MicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useSyncExternalStore } from "react";

const LISTENED_KEY = "zoonk:listened";

/** The learner has let a set listen here, so they know what the microphone is for. */
export function keepListened(): void {
  deviceStorage.set(LISTENED_KEY, "true");
}

/** Why the browser is about to ask for the microphone. Null once a set has listened on this device. */
export function useMicrophoneNote(): React.ReactNode {
  const t = useExtracted();

  const hasListened = useSyncExternalStore(
    subscribeToDeviceStorage,
    () => deviceStorage.get(LISTENED_KEY) !== null,
    () => true,
  );

  return hasListened ? null : (
    <p className="text-muted-foreground flex gap-2 lg:justify-end">
      <MicIcon aria-hidden="true" className="size-5 shrink-0" />
      {t("Zoonk listens on this device. Nothing is recorded.")}
    </p>
  );
}
