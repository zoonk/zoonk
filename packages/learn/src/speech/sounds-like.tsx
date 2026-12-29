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

  return (
    <div>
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
      {romanization && <p className="text-muted-foreground text-sm">{romanization}</p>}
    </div>
  );
}
