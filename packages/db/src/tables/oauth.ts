import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sessions, users } from "./accounts";
import { appNow } from "./column-types";

export const oauthClients = pgTable(
  "oauth_clients",
  {
    applicationType: text("application_type"),
    backchannelLogoutSessionRequired: boolean("backchannel_logout_session_required"),
    backchannelLogoutUri: text("backchannel_logout_uri"),
    clientCredentialsScopes: text("client_credentials_scopes").array().notNull().default([]),
    clientDiscoveryId: text("client_discovery_id"),
    clientId: text("client_id").notNull(),
    clientSecret: text("client_secret"),
    contacts: text().array().notNull().default([]),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    disabled: boolean().default(false),
    dpopBoundAccessTokens: boolean("dpop_bound_access_tokens").default(false),
    enableEndSession: boolean("enable_end_session"),
    grantTypes: text("grant_types").array().notNull().default([]),
    icon: text(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    jwks: text(),
    jwksUri: text("jwks_uri"),
    metadata: text(),
    name: text(),
    policy: text(),
    postLogoutRedirectUris: text("post_logout_redirect_uris").array().notNull().default([]),
    redirectUris: text("redirect_uris").array().notNull().default([]),
    referenceId: text("reference_id"),
    requirePKCE: boolean("require_pkce"),
    responseTypes: text("response_types").array().notNull().default([]),
    scopes: text().array().notNull().default([]),
    skipConsent: boolean("skip_consent"),
    softwareId: text("software_id"),
    softwareStatement: text("software_statement"),
    softwareVersion: text("software_version"),
    subjectType: text("subject_type"),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
    tos: text(),
    updatedAt: timestamp("updated_at", { precision: 3 }).notNull().$onUpdate(appNow),
    uri: text(),
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "oauth_clients_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("oauth_clients_client_id_key").on(t.clientId),
    index("oauth_clients_user_id_idx").on(t.userId),
  ],
);
export type OauthClient = typeof oauthClients.$inferSelect;

export const oauthResources = pgTable(
  "oauth_resources",
  {
    accessTokenTtl: integer("access_token_ttl"),
    allowedScopes: text("allowed_scopes").array().notNull().default([]),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    customClaims: text("custom_claims"),
    disabled: boolean().default(false),
    dpopBoundAccessTokensRequired: boolean("dpop_bound_access_tokens_required").default(false),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    identifier: text().notNull(),
    metadata: text(),
    name: text().notNull(),
    policyVersion: integer("policy_version").default(1),
    refreshTokenTtl: integer("refresh_token_ttl"),
    signingAlgorithm: text("signing_algorithm"),
    signingKeyId: text("signing_key_id"),
    updatedAt: timestamp("updated_at", { precision: 3 }).notNull().$onUpdate(appNow),
  },
  (t) => [uniqueIndex("oauth_resources_identifier_key").on(t.identifier)],
);
export type OauthResource = typeof oauthResources.$inferSelect;

export const oauthClientResources = pgTable(
  "oauth_client_resources",
  {
    clientId: text("client_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    metadata: text(),
    resourceId: text("resource_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.clientId],
      foreignColumns: [oauthClients.clientId],
      name: "oauth_client_resources_client_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.resourceId],
      foreignColumns: [oauthResources.identifier],
      name: "oauth_client_resources_resource_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("oauth_client_resources_client_id_resource_id_key").on(t.clientId, t.resourceId),
    index("oauth_client_resources_resource_id_idx").on(t.resourceId),
  ],
);
export type OauthClientResource = typeof oauthClientResources.$inferSelect;

export const oauthRefreshTokens = pgTable(
  "oauth_refresh_tokens",
  {
    authTime: timestamp("auth_time", { precision: 3 }),
    authorizationCodeId: text("authorization_code_id"),
    clientId: text("client_id").notNull(),
    confirmation: text(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    referenceId: text("reference_id"),
    requestedUserInfoClaims: text("requested_user_info_claims").array().notNull().default([]),
    resources: text().array().notNull().default([]),
    revoked: timestamp({ precision: 3 }),
    rotatedAt: timestamp("rotated_at", { precision: 3 }),
    rotationReplayExpiresAt: timestamp("rotation_replay_expires_at", { precision: 3 }),
    rotationReplayResponse: text("rotation_replay_response"),
    scopes: text().array().notNull().default([]),
    sessionId: uuid("session_id"),
    token: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.clientId],
      foreignColumns: [oauthClients.clientId],
      name: "oauth_refresh_tokens_client_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId],
      foreignColumns: [sessions.id],
      name: "oauth_refresh_tokens_session_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "oauth_refresh_tokens_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("oauth_refresh_tokens_authorization_code_id_idx").on(t.authorizationCodeId),
    index("oauth_refresh_tokens_client_id_idx").on(t.clientId),
    index("oauth_refresh_tokens_session_id_idx").on(t.sessionId),
    uniqueIndex("oauth_refresh_tokens_token_key").on(t.token),
    index("oauth_refresh_tokens_user_id_idx").on(t.userId),
  ],
);
export type OauthRefreshToken = typeof oauthRefreshTokens.$inferSelect;

export const oauthAccessTokens = pgTable(
  "oauth_access_tokens",
  {
    authorizationCodeId: text("authorization_code_id"),
    clientId: text("client_id").notNull(),
    confirmation: text(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    referenceId: text("reference_id"),
    refreshId: uuid("refresh_id"),
    requestedUserInfoClaims: text("requested_user_info_claims").array().notNull().default([]),
    resources: text().array().notNull().default([]),
    revoked: timestamp({ precision: 3 }),
    scopes: text().array().notNull().default([]),
    sessionId: uuid("session_id"),
    token: text().notNull(),
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.clientId],
      foreignColumns: [oauthClients.clientId],
      name: "oauth_access_tokens_client_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.refreshId],
      foreignColumns: [oauthRefreshTokens.id],
      name: "oauth_access_tokens_refresh_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId],
      foreignColumns: [sessions.id],
      name: "oauth_access_tokens_session_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "oauth_access_tokens_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("oauth_access_tokens_authorization_code_id_idx").on(t.authorizationCodeId),
    index("oauth_access_tokens_client_id_idx").on(t.clientId),
    index("oauth_access_tokens_refresh_id_idx").on(t.refreshId),
    index("oauth_access_tokens_session_id_idx").on(t.sessionId),
    uniqueIndex("oauth_access_tokens_token_key").on(t.token),
    index("oauth_access_tokens_user_id_idx").on(t.userId),
  ],
);
export type OauthAccessToken = typeof oauthAccessTokens.$inferSelect;

export const oauthConsents = pgTable(
  "oauth_consents",
  {
    clientId: text("client_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    referenceId: text("reference_id"),
    requestedUserInfoClaims: text("requested_user_info_claims").array().notNull().default([]),
    resources: text().array().notNull().default([]),
    scopes: text().array().notNull().default([]),
    updatedAt: timestamp("updated_at", { precision: 3 }).notNull().$onUpdate(appNow),
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.clientId],
      foreignColumns: [oauthClients.clientId],
      name: "oauth_consents_client_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "oauth_consents_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("oauth_consents_client_id_idx").on(t.clientId),
    index("oauth_consents_user_id_idx").on(t.userId),
  ],
);
export type OauthConsent = typeof oauthConsents.$inferSelect;

/** The id is a digest of a client assertion's `jti`, so a replayed assertion collides on insert. */
export const oauthClientAssertions = pgTable("oauth_client_assertions", {
  expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
  id: text().primaryKey(),
});
export type OauthClientAssertion = typeof oauthClientAssertions.$inferSelect;

export const deviceCodes = pgTable(
  "device_codes",
  {
    clientId: text("client_id"),
    deviceCode: text("device_code").notNull(),
    expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lastPolledAt: timestamp("last_polled_at", { precision: 3 }),
    oauthClientId: text("oauth_client_id"),
    pollingInterval: integer("polling_interval"),
    resources: text().array().notNull().default([]),
    scope: text(),
    status: text().notNull(),
    userCode: text("user_code").notNull(),
    userId: text("user_id"),
  },
  (t) => [
    uniqueIndex("device_codes_device_code_key").on(t.deviceCode),
    uniqueIndex("device_codes_user_code_key").on(t.userCode),
  ],
);
export type DeviceCode = typeof deviceCodes.$inferSelect;
