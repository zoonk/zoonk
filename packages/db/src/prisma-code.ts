// oxlint-disable-next-line import/no-unassigned-import -- It has to run before Prisma loads.
import "./interpret-schemas";
import { CastExpr } from "@prisma/orm-family-sql/relational-core/ast";
import { CodecImpl, renderTsLiteral } from "@prisma/orm-framework/components/codec";
import { all, and, not, or } from "@prisma/orm-postgres/orm-client";
import postgres, { param } from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import {
  PostgresCodecDescriptor,
  definePostgresCodecs,
} from "@prisma/orm-target-postgres/target/codec-descriptor";
import { pgEnumDescriptor } from "@prisma/orm-target-postgres/target/codecs";
import { pgDate, pgEnum } from "@prisma/orm-target-postgres/target/data-types";

/** This copy's parts of Prisma. Take them from `shared-prisma.ts`, which every copy shares. */
export const prismaCode = {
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
};
