"use client";

import { useExtracted } from "next-intl";
import { TaughtText } from "../language/taught-text";

export function SoundsLike({
  language,
  respelling,
  romanization,
  word,
}: {
  language: string;
  respelling: string | null;
  romanization?: string | null;
  word: string;
}) {
  const t = useExtracted();
  const sound = respelling ? t("sounds like {respelling}", { respelling }) : romanization;

  return (
    <p className="flex items-baseline gap-2">
      <TaughtText className="font-semibold" language={language}>
        {word}
      </TaughtText>
      {sound && <span className="text-muted-foreground text-sm">{sound}</span>}
    </p>
  );
}
