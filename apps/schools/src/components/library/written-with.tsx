import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { useExtracted } from "next-intl";

/** That AI wrote it and how it was checked, once at the end of anything a teacher may hand out. */
export function WrittenWith({ sources }: { sources: PlanContent["sources"] }) {
  const t = useExtracted();

  return (
    <footer className="text-muted-foreground flex max-w-[62ch] flex-col gap-2 text-xs leading-5">
      <p>{t("Written with AI and checked by two other AI readers. Read it before you use it.")}</p>
      {sources.length > 0 && (
        <ul className="flex flex-col gap-1">
          {sources.map(({ publisher, title, url }) => (
            <li key={title}>
              {url ? (
                <a
                  className="underline underline-offset-2"
                  href={url}
                  rel="noreferrer"
                  target="_blank"
                >
                  {title}
                </a>
              ) : (
                title
              )}
              {publisher && <span>{`, ${publisher}`}</span>}
            </li>
          ))}
        </ul>
      )}
    </footer>
  );
}
