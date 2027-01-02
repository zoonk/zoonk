import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowIcon,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { DownloadIcon } from "lucide-react";

/** A row that downloads its file. The address names the school, since another may be open in another tab. */
export function FileRow({
  children,
  icon,
  id,
  schoolId,
  trailing,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
  id: string;
  schoolId: string;
  trailing?: string;
}) {
  return (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      download
      href={`/settings/contract/file?${new URLSearchParams({ of: id, school: schoolId }).toString()}`}
    >
      <ListRowIcon>{icon}</ListRowIcon>
      <ListRowContent>{children}</ListRowContent>
      {trailing && <ListRowTrailing>{trailing}</ListRowTrailing>}
      <DownloadIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
    </a>
  );
}
