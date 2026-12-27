import { sql } from "drizzle-orm";
import {
  bigint,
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
import { contractPriceUnit, contractProduct, contractState } from "./enums";

/** From "talk to us" to over. Agreeing something new makes another one, so the old one stays. */
export const organizationContracts = pgTable.withRLS(
  "organization_contracts",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    product: contractProduct().notNull(),
    state: contractState().default("asked").notNull(),
    /** Who signs. Null while someone we have no organization for only asked to talk. */
    organizationId: uuid("organization_id"),
    /** The signer's own organizations it covers, such as a network's schools. Empty means all of them. */
    coveredIds: uuid("covered_ids").array().notNull().default([]),
    /** What they told us when they asked to talk. */
    askedFor: text("asked_for"),
    contactName: text("contact_name"),
    contactRole: text("contact_role"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    /** How many were agreed. A number to compare with, never a lock. */
    people: integer(),
    /** In the currency's smallest unit. Null for a trial. */
    price: bigint({ mode: "bigint" }),
    priceUnit: contractPriceUnit("price_unit").default("everyone").notNull(),
    currency: varchar({ length: 3 }),
    startsOn: date("starts_on", { mode: "date" }),
    /** Its last day. The day before `startsOn` when it was replaced before it started. */
    endsOn: date("ends_on", { mode: "date" }),
    /** The last day that was agreed, while another one ends this sooner. Null when `endsOn` is it. */
    agreedEndsOn: date("agreed_ends_on", { mode: "date" }),
    /** The plans (`subscriptionId`) this one takes the place of from its first day. */
    replacesIds: uuid("replaces_ids").array().notNull().default([]),
    payHow: text("pay_how"),
    /** Null when it's paid at once. */
    payEveryMonths: smallint("pay_every_months"),
    orderNumber: text("order_number"),
    /** The most our AI may write for it, in dollars. Null for our usual amount. */
    contentUsd: integer("content_usd"),
    fileUrl: text("file_url"),
    fileName: text("file_name"),
    notes: text(),
    subscriptionId: uuid("subscription_id"),
    /** The first trial (`subscriptionId`) of whoever started this one too, whose amount it spends. Null for its own. */
    spendsFromId: uuid("spends_from_id"),
    /** The staff accounts that gave it, and that ended it before its last day. */
    givenById: uuid("given_by_id"),
    givenAt: timestamp("given_at", { precision: 3 }),
    endedById: uuid("ended_by_id"),
    endedAt: timestamp("ended_at", { precision: 3 }),
    endedWhy: text("ended_why"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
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
    uniqueIndex("organization_contracts_subscription_id_key").on(t.subscriptionId),
  ],
);
export type OrganizationContract = typeof organizationContracts.$inferSelect;

export const contractPayments = pgTable.withRLS(
  "contract_payments",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    contractId: uuid("contract_id").notNull(),
    dueOn: date("due_on", { mode: "date" }).notNull(),
    /** In the contract's currency, in its smallest unit. Null until what was used is counted. */
    amount: bigint({ mode: "bigint" }),
    paidOn: date("paid_on", { mode: "date" }),
    /** The invoice our team attached. */
    fileUrl: text("file_url"),
    fileName: text("file_name"),
    /** The staff account that said it came. */
    saidById: uuid("said_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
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
    uniqueIndex("contract_payments_contract_id_due_on_key").on(t.contractId, t.dueOn),
    index("contract_payments_open_idx")
      .on(t.dueOn)
      .where(sql`(paid_on IS NULL)`),
  ],
);
export type ContractPayment = typeof contractPayments.$inferSelect;
