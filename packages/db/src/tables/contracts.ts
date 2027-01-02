import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organizations, subscriptions } from "./accounts";
import { appNow } from "./column-types";
import { contractPaymentKind, contractPriceUnit, contractProduct, contractState } from "./enums";

/**
 * From "talk to us" to over. What was agreed never changes: agreeing on something new makes another one, which
 * says whose place it takes. Nothing outside core's `contracts` folder reads a row, since when one runs and what's
 * asked for it depend on the others and on the day.
 */
export const organizationContracts = pgTable(
  "organization_contracts",
  {
    /**
     * Whether AI is inside the price, and up to how much each month, in the currency's smallest unit. A check
     * refuses one without the other. Past it, AI goes on the next payment. Null: AI isn't sold apart.
     */
    aiInside: boolean("ai_inside"),
    aiInsideUpTo: bigint("ai_inside_up_to", { mode: "bigint" }),
    /** What they told us when they asked to talk. */
    askedFor: text("asked_for"),
    contactEmail: text("contact_email"),
    contactName: text("contact_name"),
    contactPhone: text("contact_phone"),
    contactRole: text("contact_role"),
    /** The signer's own organizations it covers, such as a network's schools. Empty means all of them. */
    coveredIds: uuid("covered_ids").array().notNull().default([]),
    /** The most our AI may write for it, in dollars. Null for our usual amount. */
    contentUsd: integer("content_usd"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    currency: varchar({ length: 3 }),
    endedAt: timestamp("ended_at", { precision: 3 }),
    endedById: uuid("ended_by_id"),
    /** The last day our team chose when it ended it. Another contract that takes its place writes nothing here. */
    endedOn: date("ended_on", { mode: "date" }),
    endedWhy: text("ended_why"),
    /** The last day that was agreed. */
    endsOn: date("ends_on", { mode: "date" }),
    fileName: text("file_name"),
    fileUrl: text("file_url"),
    givenAt: timestamp("given_at", { precision: 3 }),
    /** The staff accounts that gave it, and that ended it before its last day. */
    givenById: uuid("given_by_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    notes: text(),
    orderNumber: text("order_number"),
    /** Who signs. Null while someone we have no organization for only asked to talk. */
    organizationId: uuid("organization_id"),
    /** Null when it's paid at once. */
    payEveryMonths: smallint("pay_every_months"),
    payHow: text("pay_how"),
    /** How many were agreed. A number to compare with, never a lock. */
    people: integer(),
    /** In the currency's smallest unit. Null for a trial. */
    price: bigint({ mode: "bigint" }),
    priceUnit: contractPriceUnit("price_unit").default("everyone").notNull(),
    product: contractProduct().notNull(),
    /** The plans whose place it takes from its first day. They're over the day before. */
    replacesIds: uuid("replaces_ids").array().notNull().default([]),
    /** The first trial (`subscriptionId`) of whoever started this one too, whose amount it spends. Null for its own. */
    spendsFromId: uuid("spends_from_id"),
    startsOn: date("starts_on", { mode: "date" }),
    state: contractState().default("asked").notNull(),
    subscriptionId: uuid("subscription_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "organization_contracts_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.subscriptionId],
      foreignColumns: [subscriptions.id],
      name: "organization_contracts_subscription_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("organization_contracts_asked_idx")
      .on(t.product, t.createdAt)
      .where(sql`(state = 'asked'::"ContractState")`),
    index("organization_contracts_organization_id_idx").on(t.organizationId),
    index("organization_contracts_replaces_ids_idx").using("gin", t.replacesIds),
    uniqueIndex("organization_contracts_subscription_id_key").on(t.subscriptionId),
    check(
      "organization_contracts_ai_inside_check",
      sql`((ai_inside IS TRUE) = (ai_inside_up_to IS NOT NULL))`,
    ),
  ],
);
export type OrganizationContract = typeof organizationContracts.$inferSelect;

export const contractPayments = pgTable(
  "contract_payments",
  {
    /** In the contract's currency, in its smallest unit. It's final: what's still being counted has no row. */
    amount: bigint({ mode: "bigint" }).notNull(),
    contractId: uuid("contract_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    dueOn: date("due_on", { mode: "date" }).notNull(),
    fileName: text("file_name"),
    /** The invoice our team attached. */
    fileUrl: text("file_url"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: contractPaymentKind().notNull(),
    paidOn: date("paid_on", { mode: "date" }),
    /** The staff account that said it came. */
    saidById: uuid("said_by_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.contractId],
      foreignColumns: [organizationContracts.id],
      name: "contract_payments_contract_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("contract_payments_contract_id_kind_due_on_key").on(t.contractId, t.kind, t.dueOn),
    index("contract_payments_open_idx")
      .on(t.dueOn)
      .where(sql`(paid_on IS NULL)`),
  ],
);
export type ContractPayment = typeof contractPayments.$inferSelect;
