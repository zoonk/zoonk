import { useExtracted } from "next-intl";

const DATA_NOTE_CLASS = "text-muted-foreground mt-1 text-xs";

/** What a drawing's numbers are: an official table's, the learner's own file's, or made up. */
export function DataNote({
  fileId,
  fileName,
  isNamed = false,
  source,
  url,
}: {
  fileId?: string | null;
  fileName?: string | null;
  /** Whoever wrote the numbers vouches for `source`, so its name is enough without an address. */
  isNamed?: boolean;
  source: string | null;
  url?: string | null;
}) {
  const t = useExtracted();

  if (fileId) {
    return (
      <p className={`${DATA_NOTE_CLASS} wrap-anywhere`} data-slot="data-note">
        {fileName
          ? t({
              description:
                "[from-file] Under a chart of the person's own numbers. {file} is the name of the file they sent, like “sales.csv”.",
              message: "From {file}",
              values: { file: fileName },
            })
          : t("From your file")}
      </p>
    );
  }

  if (source && !url && isNamed) {
    return (
      <p className={DATA_NOTE_CLASS} data-slot="data-note">
        {t("Source: {source}", { source })}
      </p>
    );
  }

  if (!source || !url) {
    return (
      <p className={DATA_NOTE_CLASS} data-slot="data-note">
        {t("Example numbers, not real data")}
      </p>
    );
  }

  const label = t("Source: {source}", { source });
  const start = label.indexOf(source);

  return (
    <p className={DATA_NOTE_CLASS} data-slot="data-note">
      {label.slice(0, start)}
      <a
        className="hover:text-foreground focus-visible:ring-ring/50 hit-area soft-link relative rounded-sm outline-none focus-visible:ring-3"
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
