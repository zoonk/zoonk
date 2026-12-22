export const OFFERED_PRODUCT = { product: { archivedAt: null } };

/**
 * A problem the company still helps with: its lessons are up, and of the products that solve it at
 * least one is still offered.
 */
export const ANSWERED_PROBLEM = {
  NOT: { course: { archivedAt: { not: null } } },
  OR: [{ products: { none: {} } }, { products: { some: OFFERED_PRODUCT } }],
  answerable: true,
};
