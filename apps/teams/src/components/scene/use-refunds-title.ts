import { useExtracted } from "next-intl";

/** The made-up company's own course in every picture. */
export function useRefundsTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "A made-up company's course in a picture: what a shop does when somebody wants their money back later than it promises.",
    message: "Refunds after 30 days",
  });
}
