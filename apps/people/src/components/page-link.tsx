import NextLink from "next/link";

/** Loads its whole page ahead, so a tap opens it at once. */
export function PageLink({
  href,
  ...props
}: Omit<React.ComponentProps<typeof NextLink>, "href" | "prefetch"> & { href: string }) {
  return <NextLink href={href} prefetch {...props} />;
}
