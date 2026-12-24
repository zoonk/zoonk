import { documentPageRule, toPageName } from "./page-rules";
import { type Paper } from "./paper";

export type DocumentProps = {
  /** One per document in a file, such as the student's id. */
  id: string;
  /** One of many in a file, so its pages count from 1. */
  isInSet?: boolean;
  lang: string;
  paper: Paper;
};

/** One thing to print, from its first page to its last. */
export function PrintDocument({
  children,
  footer,
  id,
  isInSet,
  kind,
  lang,
  paper,
}: DocumentProps & {
  children: React.ReactNode;
  /** `null` for a page that reaches the paper's edges and has no footer. */
  footer: string | null;
  kind: string;
}) {
  const name = toPageName(id);

  return (
    <article
      data-edge={footer === null ? "paper" : undefined}
      data-kind={kind}
      data-page={name}
      data-paper={paper}
      data-slot="print-document"
      lang={lang}
      style={{ page: name }}
    >
      <style>{documentPageRule({ footer, isInSet, name, paper })}</style>
      {children}
    </article>
  );
}
