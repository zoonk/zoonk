import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  bytea,
  check,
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
import { appNow } from "./column-types";
import { subscriptionProvider } from "./enums";

export const users = pgTable(
  "users",
  {
    analyticsDisabled: boolean("analytics_disabled").default(false).notNull(),
    banExpires: timestamp("ban_expires", { precision: 3 }),
    banReason: text("ban_reason"),
    banned: boolean().default(false),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    email: text().notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    /** The guests who became this account, so work a device still holds for one is the learner's. */
    guestIds: uuid("guest_ids")
      .array()
      .default(sql`ARRAY[]::uuid[]`)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    image: text(),
    /** Inactive for 30 days, a guest is deleted; signing up moves their progress to the account. */
    isAnonymous: boolean("is_anonymous").default(false).notNull(),
    name: text().notNull(),
    role: text(),
    /** Made by an app store to check a release: Google Play's robots, or the login we give reviewers. */
    storeReviewer: boolean("store_reviewer").default(false).notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    updatedAt: timestamp("updated_at", { precision: 3 }).notNull().$onUpdate(appNow),
    username: text(),
  },
  (t) => [
    uniqueIndex("users_email_key").on(t.email),
    index("users_is_anonymous_created_at_idx").on(t.isAnonymous, t.createdAt),
    uniqueIndex("users_stripe_customer_id_key").on(t.stripeCustomerId),
    uniqueIndex("users_username_key").on(t.username),
  ],
);
export type User = typeof users.$inferSelect;

export const sessions = pgTable(
  "sessions",
  {
    activeOrganizationId: uuid("active_organization_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    impersonatedBy: uuid("impersonated_by"),
    ipAddress: text("ip_address"),
    /** How they signed in, for a proof of training that has to say it. Null: a session from before the column. */
    signedInWith: text("signed_in_with"),
    token: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 }).notNull().$onUpdate(appNow),
    userAgent: text("user_agent"),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "sessions_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("sessions_token_key").on(t.token),
    index("sessions_user_id_idx").on(t.userId),
  ],
);
export type Session = typeof sessions.$inferSelect;

/** Better Auth's passkey plugin owns these rows. A staff person's passkey approves content fixes. */
export const passkeys = pgTable(
  "passkeys",
  {
    aaguid: text(),
    backedUp: boolean("backed_up").notNull(),
    counter: integer().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow),
    /** Base64url. */
    credentialID: text("credential_id").notNull(),
    deviceType: text("device_type").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    name: text(),
    /** Base64 of the COSE public key. */
    publicKey: text("public_key").notNull(),
    transports: text(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "passkeys_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("passkeys_credential_id_key").on(t.credentialID),
    index("passkeys_user_id_idx").on(t.userId),
  ],
);
export type Passkey = typeof passkeys.$inferSelect;

/**
 * An Android restore key, which Google moves to the learner's next phone. It signs that phone in
 * only while the session that registered it lasts, so signing out ends every copy.
 */
export const restoreKeys = pgTable(
  "restore_keys",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The WebAuthn credential ID, base64url. */
    id: text().primaryKey(),
    publicKey: bytea("public_key").notNull(),
    sessionId: uuid("session_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId],
      foreignColumns: [sessions.id],
      name: "restore_keys_session_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("restore_keys_session_id_key").on(t.sessionId),
  ],
);
export type RestoreKey = typeof restoreKeys.$inferSelect;

export const accounts = pgTable(
  "accounts",
  {
    accessToken: text("access_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { precision: 3 }),
    accountId: text("account_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    idToken: text("id_token"),
    password: text(),
    providerId: text("provider_id").notNull(),
    refreshToken: text("refresh_token"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { precision: 3 }),
    scope: text(),
    updatedAt: timestamp("updated_at", { precision: 3 }).notNull().$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "accounts_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("accounts_provider_id_account_id_key").on(t.providerId, t.accountId),
    index("accounts_user_id_idx").on(t.userId),
  ],
);
export type Account = typeof accounts.$inferSelect;

export const verifications = pgTable(
  "verifications",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    identifier: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 }).notNull().$onUpdate(appNow),
    value: text().notNull(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);
export type Verification = typeof verifications.$inferSelect;

export const organizations = pgTable(
  "organizations",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** One or two neutral sentences. In English, or in its page's language when its website gave it. */
    description: text(),
    /**
     * The registrable domain of the official site research fetched (vercel.com), measured from the
     * fetched address and never taken from model output. Only core writes it, never Better Auth.
     */
    domain: text(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: text().default("brand").notNull(),
    /**
     * Its pages on social networks, in the order shown: https only, one per network. Null while nobody
     * has looked for them; an empty list says it has none.
     */
    links: text().array(),
    logo: text(),
    logoColor: varchar("logo_color", { length: 7 }),
    /** Since when its own website may still give it a logo. Null once it has one or someone took it off. */
    logoOwedAt: timestamp("logo_owed_at", { precision: 3 }).defaultNow().$defaultFn(appNow),
    metadata: text(),
    name: text().notNull(),
    slug: text().notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    /** Runs that tried to put its courses on topics since `topicsOwedAt` was set. */
    topicAttempts: smallint("topic_attempts").default(0).notNull(),
    /** Since when a course on its page may be on no topic. Null once each was put on one. */
    topicsOwedAt: timestamp("topics_owed_at", { precision: 3 }).defaultNow().$defaultFn(appNow),
    website: text(),
  },
  (t) => [
    uniqueIndex("organizations_domain_key").on(t.domain),
    uniqueIndex("organizations_slug_key").on(t.slug),
    uniqueIndex("organizations_stripe_customer_id_key").on(t.stripeCustomerId),
  ],
);
export type Organization = typeof organizations.$inferSelect;

export const members = pgTable(
  "members",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The cards this person put away on the company's dashboard, as `HOME_CARDS` in core. */
    homePutAway: text("home_put_away").array().notNull().default([]),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    /** Set when the last owner's account is gone and this admin owns the page. Null once emailed. */
    ownerMailOwedAt: timestamp("owner_mail_owed_at", { precision: 3 }),
    role: text().default("member").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "members_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "members_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("members_organization_id_user_id_key").on(t.organizationId, t.userId),
    index("members_user_id_idx").on(t.userId),
  ],
);
export type Member = typeof members.$inferSelect;

export const invitations = pgTable(
  "invitations",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    email: text().notNull(),
    expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    inviterId: uuid("inviter_id").notNull(),
    organizationId: uuid("organization_id").notNull(),
    role: text(),
    status: text().default("pending").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.inviterId],
      foreignColumns: [users.id],
      name: "invitations_inviter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "invitations_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("invitations_email_idx").on(t.email),
    index("invitations_organization_id_idx").on(t.organizationId),
  ],
);
export type Invitation = typeof invitations.$inferSelect;

export const subscriptions = pgTable(
  "subscriptions",
  {
    /** What a company's plan pays for a dollar of our AI, in micros, from when it was first saved. Null on a person's plan. */
    aiPriceMicros: integer("ai_price_micros"),
    billingInterval: text("billing_interval"),
    cancelAt: timestamp("cancel_at", { precision: 3 }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false),
    canceledAt: timestamp("canceled_at", { precision: 3 }),
    endedAt: timestamp("ended_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    periodEnd: timestamp("period_end", { precision: 3 }),
    periodStart: timestamp("period_start", { precision: 3 }),
    plan: text().notNull(),
    provider: subscriptionProvider().default("stripe").notNull(),
    /** Google Play refunds a purchase left unacknowledged for three days, so a pending one is checked again within hours. Null for other stores. */
    providerAcknowledged: boolean("provider_acknowledged"),
    providerEnvironment: text("provider_environment"),
    providerEventId: text("provider_event_id"),
    providerProductId: text("provider_product_id"),
    /** Rejects delayed notifications and concurrent stale updates. */
    providerSignedAt: timestamp("provider_signed_at", { precision: 3 }),
    /**
     * Apple's originalTransactionId or Google Play's purchase token, required by a database check:
     * one Zoonk owner per subscription.
     */
    providerSubscriptionId: text("provider_subscription_id"),
    /**
     * When the page a company's card was bought on was opened, and null for older ones. Stripe leaves a page open for
     * a day, and one from before the company closed gives no plan.
     */
    pageOpenedAt: timestamp("page_opened_at", { precision: 3 }),
    providerTransactionId: text("provider_transaction_id"),
    referenceId: uuid("reference_id").notNull(),
    seats: integer(),
    /**
     * When a company's card first worked, which `periodStart` stops saying after a month. Null for older ones, and
     * until its first payment goes through.
     */
    startedAt: timestamp("started_at", { precision: 3 }),
    status: text().default("incomplete"),
    stripeCustomerId: text("stripe_customer_id"),
    stripeScheduleId: text("stripe_schedule_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    trialEnd: timestamp("trial_end", { precision: 3 }),
    trialStart: timestamp("trial_start", { precision: 3 }),
    /**
     * Database checks keep it equal to `referenceId` for Apple and Google; its cascade closes
     * notification races during account deletion.
     */
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "subscriptions_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("subscriptions_provider_provider_subscription_id_key").on(
      t.provider,
      t.providerSubscriptionId,
    ),
    index("subscriptions_reference_id_idx").on(t.referenceId),
    index("subscriptions_status_idx").on(t.status),
    uniqueIndex("subscriptions_stripe_subscription_id_key").on(t.stripeSubscriptionId),
    index("subscriptions_user_id_idx").on(t.userId),
    check(
      "subscriptions_apple_provider_subscription_id_check",
      sql`((provider <> 'apple'::"SubscriptionProvider") OR (provider_subscription_id IS NOT NULL))`,
    ),
    check(
      "subscriptions_apple_user_id_check",
      sql`((provider <> 'apple'::"SubscriptionProvider") OR (user_id IS NOT NULL))`,
    ),
    check(
      "subscriptions_google_provider_subscription_id_check",
      sql`((provider <> 'google'::"SubscriptionProvider") OR (provider_subscription_id IS NOT NULL))`,
    ),
    check(
      "subscriptions_google_user_id_check",
      sql`((provider <> 'google'::"SubscriptionProvider") OR (user_id IS NOT NULL))`,
    ),
    check(
      "subscriptions_user_reference_matches_check",
      sql`((user_id IS NULL) OR (user_id = reference_id))`,
    ),
  ],
);
export type Subscription = typeof subscriptions.$inferSelect;

export const rateLimits = pgTable(
  "rate_limits",
  {
    count: integer().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    key: text().notNull(),
    lastRequest: bigint("last_request", { mode: "bigint" }).notNull(),
  },
  (t) => [uniqueIndex("rate_limits_key_key").on(t.key)],
);
export type RateLimit = typeof rateLimits.$inferSelect;

/**
 * Kept so an admin can remove a deleted account's analytics from PostHog by hand. `userId` is its
 * PostHog distinct id, and nothing else about the person is kept.
 */
export const accountDeletions = pgTable(
  "account_deletions",
  {
    analyticsRemovedAt: timestamp("analytics_removed_at", { precision: 3 }),
    deletedAt: timestamp("deleted_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    index("account_deletions_analytics_removed_at_deleted_at_idx").on(
      t.analyticsRemovedAt,
      t.deletedAt,
    ),
  ],
);
export type AccountDeletion = typeof accountDeletions.$inferSelect;

/** Marco Civil art. 15 requires six months of access records, including after account deletion. */
export const accessRecords = pgTable(
  "access_records",
  {
    createdAt: timestamp("created_at", { precision: 3 }).notNull(),
    id: uuid().primaryKey(),
    ipAddress: text("ip_address"),
    userId: uuid("user_id").notNull(),
  },
  (t) => [index("access_records_created_at_idx").on(t.createdAt)],
);
export type AccessRecord = typeof accessRecords.$inferSelect;
