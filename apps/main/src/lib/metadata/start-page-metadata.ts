import { type Metadata } from "next";

/** A page that is only a way to start something: nothing to find it by, and nothing to follow from it. */
export const START_PAGE_METADATA = {
  alternates: null,
  robots: { follow: false, index: false },
} satisfies Metadata;
