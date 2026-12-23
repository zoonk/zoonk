/** One of the two command lines built from this folder. Each keeps its own logins. */
export type Program = {
  /** Which data the approval page describes; the server refuses a login that asks for another. */
  access: "companies" | "staff";
  clientId: string;
  /** What people type to run it. */
  command: string;
  credentials: string;
  deniedHint: string;
  scope: string;
};

export const STAFF: Program = {
  access: "staff",
  clientId: "zoonk-cli",
  command: "pnpm zoonk",
  credentials: "credentials.db",
  deniedHint: "Only a Zoonk staff account can approve it. ",
  scope: "staff:read staff:propose staff:repair offline_access",
};

export const COMPANY: Program = {
  access: "companies",
  clientId: "zoonk-brands-cli",
  command: "zoonk",
  credentials: "companies.db",
  deniedHint: "",
  scope: "brand:read brand:propose offline_access",
};
