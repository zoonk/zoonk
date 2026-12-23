import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { NO_WAY_BACK } from "@zoonk/learn/shell/learn-shell";
import { PageTopBar } from "@zoonk/ui/components/page-top";
import { DashboardBarAccount } from "./dashboard-account";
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
