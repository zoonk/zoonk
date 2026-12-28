"use client";

import { SoundInBar } from "@zoonk/learn/_components/main-action-slot";
import { Button } from "@zoonk/ui/components/button";
import { Volume2 } from "lucide-react";
import { useExtracted } from "next-intl";
import { ActivityBarAction } from "./activity-bar-action";

/** The sound the screen asks about, as its main action. */
export function ListenAction({ busy, onPress }: { busy?: boolean; onPress: () => void }) {
  const t = useExtracted();

  return (
    <ActivityBarAction busy={busy} onPress={onPress} plays>
      {t({ description: "[play-sound] A button that plays a sound.", message: "Listen" })}
    </ActivityBarAction>
  );
}

/** The same sound beside the main action, once the learner is finding its notes. */
export function ListenAgain({ onPress }: { onPress: () => void }) {
  const t = useExtracted();

  return (
    <SoundInBar>
      <Button
        aria-label={t({
          description: "[play-sound] A button that plays a sound.",
          message: "Listen",
        })}
        onClick={onPress}
        size="icon"
        variant="outline"
      >
        <Volume2 aria-hidden="true" />
      </Button>
    </SoundInBar>
  );
}
