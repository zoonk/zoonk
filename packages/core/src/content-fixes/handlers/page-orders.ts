import { type TransactionClient, asc, eq, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { PRODUCT_ORDER } from "../../brands/products/product-order";
import { orderHandler } from "./page-order";
import { toPageUnit } from "./page-unit";

const EVERY_LANGUAGE = "Any of the page's ids works, since every language follows one order.";

const TRADE =
  "They trade places among themselves: one you leave out, hidden or added since, stays where it is.";

/** What the page has in one order for all its languages is named by the page, whichever it's in. */
const PAGE = {
  model: "BrandPage",
  owner: async (db: TransactionClient, id: string) => {
    const page = await db.query.brandPages.findFirst({
      columns: { organizationId: true },
      where: { id },
    });

    return (
      page && {
        organizationId: page.organizationId,
        unit: await toPageUnit(db, page.organizationId),
      }
    );
  },
  table: "brand_pages",
} as const;

const lockCourses = (tx: TransactionClient, homeId: string) =>
  lockCourseHome({ homeId, transaction: tx });

export const pageCourseOrder = orderHandler({
  ...PAGE,
  lock: lockCourses,
  op: "setCourses",
  place: (tx, { id, position }) =>
    tx
      .update(tables.academyCourses)
      .set({ position })
      .where(eq(tables.academyCourses.courseId, id)),
  problem:
    "Name each course once, all from one list: the page's ideas, or one product's how-to courses.",
  read: async (db, { organizationId }) => {
    const courses = await db.query.academyCourses.findMany({
      columns: { courseId: true, kind: true, position: true, productId: true },
      orderBy: (row) => [asc(row.position), asc(row.courseId)],
      where: { course: { organizationId }, originalId: { isNull: true } },
    });

    return courses.map(({ courseId, kind, position, productId }) => ({
      id: courseId,
      list: kind === "howTo" ? `howTo:${productId}` : "ideas",
      position,
    }));
  },
  rules: `Course placeIds from get_academy, in their new order, all ideas or all one product's how-to courses. ${TRADE} The first idea leads the page. ${EVERY_LANGUAGE}`,
});

export const pageTopicOrder = orderHandler({
  ...PAGE,
  lock: lockCourses,
  op: "setTopics",
  place: (tx, { id, position }) =>
    tx.update(tables.brandTopics).set({ position }).where(eq(tables.brandTopics.id, id)),
  problem: "Name each topic once.",
  read: async (db, { organizationId }) => {
    const topics = await db.query.brandTopics.findMany({
      orderBy: (row) => [asc(row.position), asc(row.id)],
      where: { organizationId },
    });

    return topics.map(({ id, position }) => ({ id, list: "topics", position }));
  },
  rules: `Topic ids from get_academy, in their new order. ${TRADE} ${EVERY_LANGUAGE}`,
});

export const pageProductOrder = orderHandler({
  ...PAGE,
  op: "setProducts",
  place: (tx, { id, position }) =>
    tx.update(tables.products).set({ position }).where(eq(tables.products.id, id)),
  problem: "Name each product once.",
  read: async (db, { organizationId }) => {
    const products = await db.query.products.findMany({
      columns: { id: true, position: true },
      orderBy: PRODUCT_ORDER,
      where: { organizationId },
    });

    return products.map(({ id, position }) => ({ id, list: "products", position }));
  },
  rules: `Product ids, in their new order. ${TRADE} ${EVERY_LANGUAGE}`,
});

export const productUseOrder = orderHandler({
  model: "Product",
  op: "setUses",
  owner: async (db, id) => {
    const product = await db.query.products.findFirst({
      columns: { organizationId: true },
      where: { id },
    });

    return product && { ...product, unit: { id, kind: "product" } };
  },
  place: (tx, { id, position }) =>
    tx.update(tables.productUses).set({ position }).where(eq(tables.productUses.id, id)),
  problem: "Name each of this product's uses once.",
  read: async (db, { id: productId }) => {
    const uses = await db.query.productUses.findMany({
      orderBy: (row) => [asc(row.position), asc(row.id)],
      where: { productId },
    });

    return uses.map(({ id, position }) => ({ id, list: "uses", position }));
  },
  rules: `ProductUse ids from list_products, in their new order. ${TRADE}`,
  table: "products",
});
