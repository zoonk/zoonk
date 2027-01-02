import { getCertificatePath, getProofPhotoPath } from "@/lib/required-paths";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { AwardIcon } from "lucide-react";

/** A record of somebody's training: ours opens its page, and one from elsewhere the file it came with. */
export function CertificateRow({
  certificate: { code, day, hasFile, id, note, title },
  company,
  hasLinks,
}: {
  certificate: {
    code: string | null;
    day: string | null;
    hasFile: boolean;
    id: string;
    note: string | null;
    title: string;
  };
  company: string;
  /** Another row of the list opens something, so this one keeps the room of its arrow. */
  hasLinks: boolean;
}) {
  const row = (
    <>
      <ListRowIcon>
        <AwardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {note && <ListRowDescription>{note}</ListRowDescription>}
      </ListRowContent>
      {day && <ListRowTrailing>{day}</ListRowTrailing>}
    </>
  );

  if (code) {
    return <ListRowLink href={getCertificatePath(code)}>{row}</ListRowLink>;
  }

  return hasFile ? (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      href={getProofPhotoPath({ company, proofId: id })}
      rel="noreferrer"
      target="_blank"
    >
      {row}
      <RowChevron />
    </a>
  ) : (
    <ListRow>
      {row}
      {hasLinks && <ListRowChevronSpace />}
    </ListRow>
  );
}
