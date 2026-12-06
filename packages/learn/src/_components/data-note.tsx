import { useExtracted } from "next-intl";

/** A null source means the numbers are a made-up example. */
export function DataNote({ source, url }: { source: string | null; url?: string | null }) {
  const t = useExtracted();

  if (!source || !url) {
    return (
      <p className="text-muted-foreground mt-1 text-xs" data-slot="data-note">
        {t("Example numbers, not real data")}
      </p>
    );
  }

  const label = t("Source: {source}", { source });
  const start = label.indexOf(source);

  return (
    <p className="text-muted-foreground text-xs" data-slot="data-note">
      {label.slice(0, start)}
      <a
        className="hover:text-foreground focus-visible:ring-ring/50 hit-area relative rounded-sm underline underline-offset-2 outline-none focus-visible:ring-[3px]"
        href={url}
        rel="noreferrer"
        target="_blank"
      >
        {source}
      </a>
      {label.slice(start + source.length)}
    </p>
  );
}
