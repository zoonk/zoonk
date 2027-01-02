/**
 * The author answers a rule's question in the report, by fixing the code or saying why it's right;
 * `blocks` marks what must be fixed rather than answered.
 */
export type Role = "design" | "engineering" | "security";

export type Rule = {
  blocks?: boolean;
  /** Only files whose current content says `"use client"` (client), or only the others (server). */
  side?: "client" | "server";
  /** A file the change creates whose path matches; for rules about new files. */
  created?: RegExp;
  files?: RegExp;
  line?: RegExp;
  /** The rule stays quiet when the change also touches a path that matches. */
  unless?: RegExp;
  name: string;
  question: string;
  role: Role;
};

export const CODE = /\.(?:mts|tsx?)$/u;
export const SOURCE =
  /^(?:apps|packages)\/[^/]+\/src\/(?!.*\.test\.)(?!.*_test-utils).*\.(?:mts|tsx?)$/u;
export const SERVER_SOURCE =
  /^(?:apps\/(?:api|main|schools|sites|teams)|packages\/(?:ai|auth|core|db|editor|learner-web|utils))\/src\/(?!.*\.test\.).*\.(?:mts|tsx?)$/u;
export const UI = /\.tsx$/u;
/** Code that draws a screen on the web, Apple or Android, its tests left out. */
export const SCREEN = /^(?!.*(?:\.test\.|Tests\/|\/src\/\w*[tT]est\w*\/)).*\.(?:tsx|swift|kt)$/u;
export const TEST_FILE =
  /(?:\.(?:test|spec)\.[cm]?[jt]sx?|\/Zoonk\w*Tests\/.+\.swift|\/src\/\w*[tT]est\w*\/.+\.kt)$/u;
