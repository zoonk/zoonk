import { type DocumentPageRow } from "@zoonk/core/brands/documents/list-brand-documents";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ArrowUpRightIcon } from "lucide-react";

/** What was read, each page opening where it was read. */
export function DocumentPages({ rows }: { rows: DocumentPageRow[] }) {
  return (
    <ListGroup>
      {rows.map(({ id, title, url }) =>
        url ? (
          <a
            className={LIST_ROW_INTERACTIVE_CLASS}
            href={url}
            key={id}
            rel="noreferrer"
            target="_blank"
          >
            <ListRowContent>
              <ListRowTitle className="wrap-anywhere">{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              <ArrowUpRightIcon aria-hidden="true" className="size-4" />
            </ListRowTrailing>
          </a>
        ) : (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle className="wrap-anywhere">{title}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ),
      )}
    </ListGroup>
  );
}
