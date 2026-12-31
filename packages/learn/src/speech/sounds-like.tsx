"use client";

import { useExtracted } from "next-intl";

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
      <span className="font-semibold" lang={language}>
        {word}
      </span>
      {sound && <span className="text-muted-foreground text-sm">{sound}</span>}
    </p>
  );
}
