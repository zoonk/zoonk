// @ts-nocheck
/** Temporary: no Prisma on this server, so only pages ported to Drizzle work. */
export const stub = new Proxy(function none() {}, {
  apply: () => stub,
  construct: () => ({}),
  get: (target, key) => (key === "prototype" ? target.prototype : key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : key === Symbol.iterator ? undefined : stub),
});
export const CastExpr = stub, CodecImpl = stub, PostgresCodecDescriptor = stub, all = stub, and = stub, contractFromJson = stub, definePostgresCodecs = stub, not = stub, or = stub, param = stub, pgDate = stub, pgEnum = stub, pgEnumDescriptor = stub, postgres = stub, renderTsLiteral = stub;
