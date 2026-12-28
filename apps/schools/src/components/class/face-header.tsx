import {
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { cn } from "@zoonk/ui/lib/utils";
import { Face } from "./face";

/** The top of a page about one person: their face, their name and where they study. */
export function FaceHeader({
  children,
  initials,
  name,
  readout,
}: {
  /** Under the name. */
  children?: React.ReactNode;
  initials: string;
  name: string;
  /** At the end of the name's row. */
  readout?: React.ReactNode;
}) {
  return (
    <PageHeader className="flex-wrap items-center">
      <div className="flex min-w-0 items-center gap-4">
        <Face className="size-12 text-base tracking-normal" initials={initials} />
        <PageHeaderContent className={cn("min-w-0", !children && "py-0")}>
          <PageTitle>
            <span className="wrap-break-word">{name}</span>
          </PageTitle>
          {children && <PageSubtitle>{children}</PageSubtitle>}
        </PageHeaderContent>
      </div>
      {readout}
    </PageHeader>
  );
}
