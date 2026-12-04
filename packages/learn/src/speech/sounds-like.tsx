"use client";

import { useExtracted } from "next-intl";

export function SoundsLike({
  language,
  respelling,
  word,
}: {
  language?: string;
  respelling: string | null;
  word: string;
}) {
  const t = useExtracted();

  return (
    <p className="flex items-baseline gap-2">
      <span className="font-semibold" lang={language}>
        {word}
      </span>
      {respelling && (
        <span className="text-muted-foreground text-sm">
          {t("sounds like {respelling}", { respelling })}
        </span>
      )}
    </p>
  );
}
