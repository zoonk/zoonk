import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleAlertIcon, type LucideIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Writing } from "./is-on-its-way";

export function PartMark({
  children,
  isRead,
  isUnsure = false,
  writing = "written",
}: {
  children: React.ReactNode;
  isRead: boolean;
  /** Only somebody who reads it can say whether it's right. */
  isUnsure?: boolean;
  writing?: Writing;
}) {
  const t = useExtracted();

  if (writing === "writing") {
    return <Spinner aria-label={t("Getting ready…")} />;
  }

  if (writing === "failed") {
    return (
      <CircleAlertIcon aria-label={t("Couldn’t be written")} className="text-warning size-4" />
    );
  }

  if (isRead) {
    return (
      <StatusMark
        label={t({ description: "Somebody opened this lesson.", message: "Already read" })}
        status="done"
      />
    );
  }

  return isUnsure ? (
    <CircleAlertIcon aria-label={t("To read")} className="text-warning size-4" />
  ) : (
    children
  );
}

export function AddPartRow({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <ListRowButton chevron={false} onClick={onClick}>
      <ListRowLeading>
        <PlusIcon aria-hidden="true" className="text-muted-foreground size-4" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

export function PickPartRow({
  busy,
  icon: Icon,
  onPick,
  title,
}: {
  busy: boolean;
  icon: LucideIcon;
  onPick: () => void;
  title: string;
}) {
  return (
    <ListRowButton chevron={false} disabled={busy} onClick={onPick}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

export function TakeOutButton(
  props: Pick<React.ComponentProps<typeof Button>, "busy" | "disabled" | "onClick">,
) {
  const t = useExtracted();

  return (
    <Button {...props} size="lg" variant="outline">
      {t({ description: "A button. Takes a part out of a course.", message: "Take it out" })}
    </Button>
  );
}
