import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleAlertIcon, type LucideIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function PartMark({
  children,
  isRead,
  writing = "written",
}: {
  children: React.ReactNode;
  isRead: boolean;
  writing?: "failed" | "notStarted" | "writing" | "written";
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

  return isRead ? (
    <StatusMark
      label={t({ description: "Somebody opened this lesson.", message: "Read" })}
      status="done"
    />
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

export function TakeOutFooter({
  variant = "outline",
  ...props
}: Pick<React.ComponentProps<typeof Button>, "busy" | "disabled" | "onClick" | "variant">) {
  const t = useExtracted();

  return (
    <DrawerFooter>
      <Button {...props} className="flex-1" size="lg" variant={variant}>
        {t({ description: "A button. Takes a part out of a course.", message: "Take it out" })}
      </Button>
    </DrawerFooter>
  );
}
