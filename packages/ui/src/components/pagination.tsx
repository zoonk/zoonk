import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { type VariantProps } from "class-variance-authority";
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";

function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      className={cn("mx-auto flex w-full justify-center", className)}
      data-slot="pagination"
      {...props}
    />
  );
}

function PaginationContent({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      className={cn("flex items-center gap-1", className)}
      data-slot="pagination-content"
      {...props}
    />
  );
}

function PaginationItem({ ...props }: React.ComponentProps<"li">) {
  return <li data-slot="pagination-item" {...props} />;
}

type PaginationLinkProps = { isActive?: boolean } & Pick<
  VariantProps<typeof buttonVariants>,
  "size"
> &
  useRender.ComponentProps<"a">;

function PaginationLink({
  className,
  isActive,
  render,
  size = "icon",
  ...props
}: PaginationLinkProps) {
  return useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        "aria-current": isActive ? "page" : undefined,
        className: cn(
          buttonVariants({ className, size, variant: isActive ? "outline" : "ghost" }),
          "picked:forced-fill",
        ),
      },
      props,
    ),
    render,
    state: { active: isActive, slot: "pagination-link" },
  });
}

/** What the controls say, in the reader's language. */
export type PaginationWords = {
  label: string;
  more: string;
  next: string;
  nextPage: string;
  previous: string;
  previousPage: string;
};

type StepProps = { link: React.ReactElement | null; words: PaginationWords };

const OFF_CLASS = "pointer-events-none opacity-50";

function PaginationPrevious({ link, words }: StepProps) {
  return (
    <PaginationLink
      aria-disabled={!link}
      aria-label={words.previousPage}
      className={cn("pl-2!", !link && OFF_CLASS)}
      render={link ?? <span role="link" />}
      size="default"
    >
      <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
      <span className="hidden sm:block">{words.previous}</span>
    </PaginationLink>
  );
}

function PaginationNext({ link, words }: StepProps) {
  return (
    <PaginationLink
      aria-disabled={!link}
      aria-label={words.nextPage}
      className={cn("pr-2!", !link && OFF_CLASS)}
      render={link ?? <span role="link" />}
      size="default"
    >
      <span className="hidden sm:block">{words.next}</span>
      <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
    </PaginationLink>
  );
}

function PaginationEllipsis({ label }: { label: string }) {
  return (
    <span
      className="flex size-9 items-center justify-center [&_svg:not([class*='size-'])]:size-4"
      data-slot="pagination-ellipsis"
    >
      <MoreHorizontalIcon aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

type PageSlot = { key: string; page: number | null };

/** The first page, the last one and the current one's neighbors, with a gap where pages are left out. */
function getPageSlots(current: number, pages: number): PageSlot[] {
  const shown = Array.from({ length: pages }, (_, index) => index + 1).filter(
    (page) => page === 1 || page === pages || Math.abs(page - current) <= 1,
  );

  return shown.flatMap((page, index) => {
    const before = shown[index - 1];
    const slot = { key: String(page), page };
    const hasGap = before !== undefined && page - before > 1;
    return hasGap ? [{ key: `before-${page}`, page: null }, slot] : [slot];
  });
}

/** A long list's pages; nothing for a list of one. `renderLink` is the app's own link to a page. */
export function PagePagination({
  page,
  pages,
  renderLink,
  words,
}: {
  page: number;
  pages: number;
  renderLink: (page: number) => React.ReactElement;
  words: PaginationWords;
}) {
  if (pages <= 1) {
    return null;
  }

  return (
    <Pagination aria-label={words.label}>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious link={page > 1 ? renderLink(page - 1) : null} words={words} />
        </PaginationItem>

        {getPageSlots(page, pages).map((slot) => (
          <PaginationItem key={slot.key}>
            {slot.page === null ? (
              <PaginationEllipsis label={words.more} />
            ) : (
              <PaginationLink
                isActive={slot.page === page}
                render={slot.page === page ? <span /> : renderLink(slot.page)}
              >
                {slot.page}
              </PaginationLink>
            )}
          </PaginationItem>
        ))}

        <PaginationItem>
          <PaginationNext link={page < pages ? renderLink(page + 1) : null} words={words} />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
