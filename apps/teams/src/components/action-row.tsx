import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { type LucideIcon } from "lucide-react";

/** One thing a sheet about somebody or something can do. */
export function ActionRow({
  busy,
  children,
  icon: Icon,
  onClick,
}: {
  busy?: boolean;
  children: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <ListRowButton aria-busy={busy} chevron={false} disabled={busy} onClick={onClick}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}
