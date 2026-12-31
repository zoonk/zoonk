"use client";

import { Button } from "@zoonk/ui/components/button";
import { TooltipKbd } from "@zoonk/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@zoonk/ui/components/tooltip";
import { useAudioKey } from "@zoonk/ui/hooks/use-keyboard";
import { CircleAlertIcon, PauseIcon, SnailIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type PromptAudio } from "../player-audio-context";

export function PromptAudioButton({
  audio,
  disabled = false,
  variant,
}: {
  audio: PromptAudio;
  disabled?: boolean;
  variant: "icon" | "inline";
}) {
  const t = useExtracted();
  const isPlaying = audio.playing === "normal";
  const Icon = isPlaying ? PauseIcon : Volume2Icon;
  const label = isPlaying ? t("Pause pronunciation") : t("Play pronunciation");
  const audioKey = useAudioKey(disabled ? () => false : audio.toggle);

  const shared = {
    ...audioKey,
    "aria-label": label,
    onClick: audio.toggle,
    type: "button",
  } as const;

  const inline = variant === "inline";

  return (
    <Tooltip>
      <TooltipTrigger
        {...shared}
        render={
          <Button
            className={inline ? undefined : "size-11"}
            disabled={disabled}
            size="icon"
            variant={inline ? "ghost" : "outline"}
          />
        }
      >
        <Icon aria-hidden="true" className={inline ? "size-5" : undefined} />
      </TooltipTrigger>

      <TooltipContent>
        {label}
        <TooltipKbd shortcut="audio" />
      </TooltipContent>
    </Tooltip>
  );
}

/** A word or a letter read aloud: its sound beside it, and the same sound slowed down. */
export function PromptAudioInline({
  audio,
  disabled,
}: Pick<React.ComponentProps<typeof PromptAudioButton>, "audio" | "disabled">) {
  const t = useExtracted();
  const isSlow = audio.playing === "slow";
  const SlowIcon = isSlow ? PauseIcon : SnailIcon;
  const label = isSlow ? t("Pause") : t("Play slowly");

  return (
    <>
      <PromptAudioButton audio={audio} disabled={disabled} variant="inline" />

      <Tooltip>
        <TooltipTrigger
          aria-label={label}
          onClick={audio.toggleSlow}
          render={<Button disabled={disabled} size="icon" variant="ghost" />}
          type="button"
        >
          <SlowIcon aria-hidden="true" className="size-5" />
        </TooltipTrigger>

        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </>
  );
}

/** The same two buttons at the end of a text's last line, however tall its letters are. */
export function PromptAudioAfterText(props: React.ComponentProps<typeof PromptAudioInline>) {
  return (
    <span className="ms-2 inline-flex h-lh items-center align-top">
      <PromptAudioInline {...props} />
    </span>
  );
}

const PLAYBACK_BUTTON_CLASS = "size-14 rounded-full [&_svg]:size-6";

/** The bar's own button holds the audio key, so these answer a press only. */
export function PromptAudioControls({ audio }: { audio: PromptAudio }) {
  const t = useExtracted();
  const idleIcon = audio.failed ? CircleAlertIcon : Volume2Icon;
  const PlayIcon = audio.playing === "normal" ? PauseIcon : idleIcon;
  const SlowIcon = audio.playing === "slow" ? PauseIcon : SnailIcon;

  return (
    <div className="flex items-center gap-3" data-slot="prompt-audio-controls">
      <Button
        aria-label={audio.playing === "normal" ? t("Pause") : t("Play again")}
        className={PLAYBACK_BUTTON_CLASS}
        onClick={audio.toggle}
        size="icon"
        type="button"
        variant="outline"
      >
        <PlayIcon aria-hidden="true" />
      </Button>

      <Button
        aria-label={audio.playing === "slow" ? t("Pause") : t("Play slowly")}
        className={PLAYBACK_BUTTON_CLASS}
        onClick={audio.toggleSlow}
        size="icon"
        type="button"
        variant="outline"
      >
        <SlowIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
