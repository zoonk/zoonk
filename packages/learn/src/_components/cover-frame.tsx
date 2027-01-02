import {
  Cover,
  CoverActions,
  CoverArt,
  CoverBody,
  CoverLine,
  type CoverSubject,
  CoverTag,
  CoverTitle,
} from "./cover";
import { CoverProgress } from "./cover-progress";

/** The cover's shape for every state: what it's about, one line and its actions. */
export function CoverFrame({
  as,
  children,
  line,
  note,
  share = 0,
  subject,
  tag,
  title,
}: Pick<React.ComponentProps<typeof CoverTitle>, "as"> & {
  /** The actions, the main one last. */
  children?: React.ReactNode;
  line?: React.ReactNode;
  /** Under the actions, what a press couldn't do. */
  note?: React.ReactNode;
  share?: number;
  subject: CoverSubject;
  tag?: React.ReactNode;
  title: string;
}) {
  return (
    <Cover>
      <CoverArt subject={subject}>{share > 0 && <CoverProgress share={share} />}</CoverArt>
      {tag && <CoverTag>{tag}</CoverTag>}
      <CoverBody>
        <CoverTitle as={as}>{title}</CoverTitle>
        {line && <CoverLine>{line}</CoverLine>}
        {children && <CoverActions>{children}</CoverActions>}
        {note && <div className="mt-2 text-sm">{note}</div>}
      </CoverBody>
    </Cover>
  );
}
