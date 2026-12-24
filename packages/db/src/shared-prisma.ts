import { prismaCode } from "./prisma-code";

declare global {
  var zoonkPrismaCode: typeof prismaCode | undefined;
}

/**
 * Next bundles a server's code more than once: pages, routes and instrumentation each get a copy. A
 * transaction can pass between them (a sign-up's guest work, what Plus includes), and Prisma refuses a
 * value that another copy of its code made. So every copy uses the first one's. Keeping Prisma out of
 * the bundle also leaves one copy, but Node then loads it file by file, which nearly doubled the time a
 * new server took to answer its first queries.
 */
globalThis.zoonkPrismaCode ??= prismaCode;

export const {
  CastExpr,
  CodecImpl,
  PostgresCodecDescriptor,
  all,
  and,
  contractFromJson,
  definePostgresCodecs,
  not,
  or,
  param,
  pgDate,
  pgEnum,
  pgEnumDescriptor,
  postgres,
  renderTsLiteral,
} = globalThis.zoonkPrismaCode;
