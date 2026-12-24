import { getDocumentPath } from "@/lib/training-paths";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { ExternalLinkIcon, FileTextIcon, GlobeIcon, ScaleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type SeenTraining } from "./course-draft";

type Sources = Pick<SeenTraining, "documents" | "official">;

function OfficialRow({ title, url }: NonNullable<Sources["official"]>[number]) {
  const row = (
    <>
      <ListRowIcon>
        <ScaleIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return url ? (
    <a className={LIST_ROW_INTERACTIVE_CLASS} href={url} rel="noreferrer" target="_blank">
      {row}
      <ExternalLinkIcon aria-hidden="true" className="text-muted-foreground size-4 self-center" />
    </a>
  ) : (
    <ListRow>{row}</ListRow>
  );
}

/** Its files by name, or the laws and guidelines we wrote it from when it had none. Nothing else was read for it. */
export function SourceRows({ company, documents, official }: Sources & { company: string }) {
  const t = useExtracted();

  return (
    <>
      {documents.map(({ id: documentId, isFile, pages, title }) => (
        <ListRowLink
          end={
            <ListRowTrailing>
              {pages !== null &&
                t("{count, plural, one {# page} other {# pages}}", { count: pages })}
              <RowChevron />
            </ListRowTrailing>
          }
          href={getDocumentPath({ company, documentId })}
          key={documentId}
        >
          <ListRowIcon>{isFile ? <FileTextIcon /> : <GlobeIcon />}</ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      ))}
      {official?.map((source) => (
        <OfficialRow key={source.title} {...source} />
      ))}
      {official?.length === 0 && (
        <ListRow>
          <ListRowIcon>
            <ScaleIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle className="text-muted-foreground font-normal">
              {t({
                description:
                  "Under “Written from”, for a course with no file, when no official text on it was found or could be read.",
                message: "No official text. Check that every lesson is right.",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRow>
      )}
    </>
  );
}
