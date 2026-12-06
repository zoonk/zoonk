import { useExtracted } from "next-intl";

/** A null source means the numbers are a made-up example. */
export function DataNote({ source, url }: { source: string | null; url?: string | null }) {
  const t = useExtracted();

  if (!source) {
    return (
      <p className="text-muted-foreground text-xs" data-slot="data-note">
        {t("Example numbers, not real data")}
      </p>
    );
  }

  const label = t("Source: {source}", { source });
  const start = url ? label.indexOf(source) : -1;

  if (!url || start < 0) {
    return (
      <p className="text-muted-foreground text-xs" data-slot="data-note">
        {label}
      </p>
    );
  }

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
