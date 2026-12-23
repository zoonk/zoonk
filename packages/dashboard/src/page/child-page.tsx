import {
  Page,
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { DashboardBack } from "./dashboard-back";

type PageProps = Pick<React.ComponentProps<typeof Page>, "children" | "className" | "measure">;

/** A page opened from another one, which its way back names. Its actions end the bar. */
export function DashboardChildPage({
  actions,
  back,
  bar,
  children,
  subtitle,
  title,
  ...page
}: PageProps & {
  actions?: React.ReactNode;
  back: { href: string; label: string };
  /** The page's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  subtitle?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <>
      <PageTopBar actions={actions} back={<DashboardBack {...back} />} />
      <Page {...page}>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{title}</PageTitle>
            {subtitle && <PageSubtitle>{subtitle}</PageSubtitle>}
          </PageHeaderContent>
        </PageHeader>
        {children}
        {bar}
      </Page>
    </>
  );
}

/** The room of a title that names a record still being read. */
export function PendingTitle() {
  return <Skeleton as="span" className="block h-7 w-56 max-w-full rounded-md" />;
}
