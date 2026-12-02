"use client";

import { HAPTIC_LABELS, SOUND_GROUPS } from "@/design-system/sounds";
import { Button } from "@zoonk/ui/components/button";
import { Switch } from "@zoonk/ui/components/switch";
import { SOUNDS, type SoundName, playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon, RepeatIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { DOC_TABLE_HEAD, DOC_TABLE_ROW } from "../../_components/doc";

const COLUMNS = "lg:grid-cols-[10rem_minmax(0,1fr)_10rem]";
const REPEAT_TIMES = 10;
const REPEAT_GAP_MS = 220;
const ALL = SOUND_GROUPS.flatMap((group) => group.names);

function haptics(name: SoundName): string {
  const steps = SOUNDS[name].haptics;

  if (steps.length === 0) {
    return "None";
  }

  const labels = steps.map((step) => HAPTIC_LABELS[step.kind]);

  if (labels.length === 2 && labels[0] === labels[1]) {
    return `${labels[0]}, twice`;
  }

  return labels.join(", then ");
}

/** Plays `select` ten times in a row, as a learner picks through a lesson, to judge it on the fiftieth tap. */
function repeat(name: SoundName, silent: boolean) {
  for (let time = 0; time < REPEAT_TIMES; time += 1) {
    setTimeout(() => playSound(name, { silent }), time * REPEAT_GAP_MS);
  }
}

export function SoundBoard() {
  const id = useId();
  const [soundsOn, setSoundsOn] = useState(true);

  useEffect(() => {
    preloadSounds(ALL);
  }, []);

  return (
    <div className="flex flex-col gap-8">
      <span className="flex items-center gap-2">
        <Switch checked={soundsOn} id={id} onCheckedChange={setSoundsOn} />
        <label className="text-sm font-medium" htmlFor={id}>
          Sounds
        </label>
        <span className="text-muted-foreground text-sm">
          {soundsOn ? "On: sound and haptic" : "Off: the haptic only, as a learner with Sounds off"}
        </span>
      </span>

      {SOUND_GROUPS.map((group) => (
        <section aria-label={group.title} className="flex flex-col" key={group.title} role="table">
          <h3 className="pb-2 font-semibold">{group.title}</h3>
          <div className={cn(DOC_TABLE_HEAD, COLUMNS)} role="row">
            <span role="columnheader">Sound</span>
            <span role="columnheader">Where it plays</span>
            <span role="columnheader">Haptic</span>
          </div>

          {group.names.map((name) => (
            <div className={cn(DOC_TABLE_ROW, COLUMNS, "items-center")} key={name} role="row">
              <span className="flex items-center gap-2" role="rowheader">
                <Button
                  aria-label={`Play ${name}`}
                  onClick={() => playSound(name, { silent: !soundsOn })}
                  size="icon-sm"
                  variant="outline"
                >
                  <PlayIcon aria-hidden="true" />
                </Button>
                {name === "select" && (
                  <Button
                    aria-label={`Play ${name} ${REPEAT_TIMES} times`}
                    onClick={() => repeat(name, !soundsOn)}
                    size="icon-sm"
                    variant="outline"
                  >
                    <RepeatIcon aria-hidden="true" />
                  </Button>
                )}
                <span className="font-mono font-medium">{name}</span>
              </span>
              <span role="cell">{SOUNDS[name].use}</span>
              <span className="text-muted-foreground" role="cell">
                {haptics(name)}
              </span>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
