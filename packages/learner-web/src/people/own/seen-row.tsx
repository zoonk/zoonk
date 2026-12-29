import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSectionTitle, PageSection as Section } from "@zoonk/learn/_components/page";
import { cn } from "@zoonk/ui/lib/utils";

/** Whole words, with where it was under them, however long either is. */
export function SeenRow({
  children,
  detail,
  isOn,
  note,
  title,
}: {
  children: React.ReactNode;
  detail?: string | null;
  isOn: boolean;
  /** Why it can't stay on as it is. */
  note?: React.ReactNode;
  title: string;
}) {
  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle className={cn("wrap-anywhere", !isOn && "text-muted-foreground")}>
          {title}
        </ListRowTitle>
        {detail && <ListRowDescription className="wrap-anywhere">{detail}</ListRowDescription>}
        {note}
      </ListRowContent>
      {children}
    </ListRow>
  );
}

/** Something others see that has no switch: it opens where it changes. */
export function SeenButton({
  detail,
  onClick,
  title,
}: {
  detail: string;
  onClick: () => void;
  title: string;
}) {
  return (
    <ListRowButton onClick={onClick}>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription className="wrap-anywhere">{detail}</ListRowDescription>
      </ListRowContent>
    </ListRowButton>
  );
}

export function SeenGroup({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <Section className="gap-1">
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>{children}</ListGroup>
    </Section>
  );
}
