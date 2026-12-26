import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { type LucideIcon } from "lucide-react";

export function DetailRow({
  icon: Icon,
  label,
  onOpen,
  value,
}: {
  icon: LucideIcon;
  label: string;
  onOpen: () => void;
  value: React.ReactNode;
}) {
  return (
    <ListRowButton aria-haspopup="dialog" onClick={onOpen}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">{value}</ListRowTrailing>
    </ListRowButton>
  );
}
