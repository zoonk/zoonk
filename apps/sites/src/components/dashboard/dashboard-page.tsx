import {
  Page,
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { NO_WAY_BACK } from "@zoonk/learn/shell/learn-shell";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isValidElement } from "react";
import { DashboardBarAccount } from "./dashboard-account";
import { DashboardBack } from "./dashboard-back";
import { DashboardCompany } from "./dashboard-company";

type PageProps = Pick<React.ComponentProps<typeof Page>, "children" | "className" | "measure">;

/** Under `lg` there is no sidebar, so the bar says whose dashboard it is and holds the account. */
function RootBar() {
  return (
    <PageTopBar
      actions={
        <div className="contents lg:hidden" data-phone-only="">
          <DashboardBarAccount />
        </div>
      }
      back={
        <div className="-ms-1 min-w-0 lg:hidden" data-phone-only="">
          <DashboardCompany />
        </div>
      }
      className={NO_WAY_BACK.computer.bare}
    />
  );
}

/** One of the pages the sidebar lists. Its own action ends its title's row. */
export function DashboardRootPage({
  action,
  children,
  title,
  ...page
}: PageProps & { action?: React.ReactNode; title: string }) {
  return (
    <>
      <RootBar />
      <Page {...page}>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{title}</PageTitle>
          </PageHeaderContent>
          {action}
        </PageHeader>
        {children}
      </Page>
    </>
  );
}

/** A page opened from another one, which its way back names. Its actions end the bar. */
export function DashboardChildPage({
  actions,
  back,
  bar,
  children,
  header,
  subtitle,
  title,
  ...page
}: PageProps & {
  actions?: React.ReactNode;
  /** The page it was opened from, or the way back itself where that isn't a page. */
  back: React.ReactElement | { href: string; label: string };
  /** The page's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  /** Draws the page's title itself, such as beside a picture. */
  header?: React.ReactNode;
  subtitle?: React.ReactNode;
  title?: React.ReactNode;
}) {
  return (
    <>
      <PageTopBar
        actions={actions}
        back={isValidElement(back) ? back : <DashboardBack {...back} />}
      />
      <Page {...page}>
        {header ?? (
          <PageHeader>
            <PageHeaderContent>
              <PageTitle>{title}</PageTitle>
              {subtitle && <PageSubtitle>{subtitle}</PageSubtitle>}
            </PageHeaderContent>
          </PageHeader>
        )}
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

/** The room of a page not known yet, under the bar its frame already has. */
export function PageRoom() {
  return (
    <>
      <RootBar />
      <Page>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>
              <PendingTitle />
            </PageTitle>
          </PageHeaderContent>
        </PageHeader>
        <RowsSkeleton />
      </Page>
    </>
  );
}
