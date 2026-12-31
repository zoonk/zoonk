import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Page, PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { RowsSkeleton } from "../_components/rows-skeleton";
import { NO_WAY_BACK } from "./learn-shell";
import { PlaceBack } from "./place-back";

/** No `className`: `Page` decides the room between a title and each block under it, the same on every page. */
type PageProps = Pick<React.ComponentProps<typeof Page>, "children" | "measure">;

/** Under `lg` there is no sidebar, so the bar says whose place it is and holds the account. */
function RootBar({
  account,
  identity,
  search,
}: {
  account: React.ReactNode;
  identity: React.ReactNode;
  search?: React.ReactNode;
}) {
  return (
    <PageTopBar
      actions={
        <div className="contents lg:hidden" data-phone-only="">
          {search}
          {account}
        </div>
      }
      back={
        <div className="-ms-1 min-w-0 lg:hidden" data-phone-only="">
          {identity}
        </div>
      }
      className={NO_WAY_BACK.computer.bare}
    />
  );
}

export function PlaceRootPage({
  account,
  action,
  children,
  hasTitle = true,
  identity,
  search,
  title,
  ...page
}: PageProps & {
  account: React.ReactNode;
  action?: React.ReactNode;
  /** False where what the page opens with says it better; its title is then for a screen reader. */
  hasTitle?: boolean;
  identity: React.ReactNode;
  /** Beside the account under `lg`, as the sidebar has its own. */
  search?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <>
      <RootBar account={account} identity={identity} search={search} />
      <Page {...page}>
        {hasTitle ? (
          // With large text the action goes under the title, whose words then end where they should.
          <PageHeader className="flex-wrap">
            <PageHeaderContent className="max-w-full">
              <PageTitle>{title}</PageTitle>
            </PageHeaderContent>
            {action}
          </PageHeader>
        ) : (
          <h1 className="sr-only">{title}</h1>
        )}
        {children}
      </Page>
    </>
  );
}

export function PlaceChildPage({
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
  back: { href: string; label: string };
  bar?: React.ReactNode;
  /** Draws the page's title itself, such as beside a picture. */
  header?: React.ReactNode;
  subtitle?: React.ReactNode;
  title?: React.ReactNode;
}) {
  return (
    <>
      <PageTopBar actions={actions} back={<PlaceBack {...back} />} />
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

export function PendingTitle() {
  return <Skeleton as="span" className="block h-7 w-56 max-w-full rounded-md" />;
}

export function PlaceChildPageSkeleton({
  back,
  children,
  title,
  ...page
}: Partial<PageProps> & { back?: string; title?: React.ReactNode }) {
  return (
    <>
      <PageTopBar
        back={
          back ? (
            <BackLink aria-label={back}>{back}</BackLink>
          ) : (
            <Skeleton className="h-3.5 w-24 rounded-sm" />
          )
        }
      />
      <Page {...page}>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{title ?? <PendingTitle />}</PageTitle>
          </PageHeaderContent>
        </PageHeader>
        {children ?? <RowsSkeleton />}
      </Page>
    </>
  );
}
