import { type ProjectionExpr } from "@prisma/orm-family-sql/relational-core/ast";
import {
  CodecImpl,
  type DataTypeValue,
  renderTsLiteral,
} from "@prisma/orm-framework/components/codec";
import { type JsonValue } from "@prisma/orm-framework/contract/types";
import {
  PostgresCodecDescriptor,
  definePostgresCodecs,
} from "@prisma/orm-target-postgres/target/codec-descriptor";
import { pgEnumDescriptor } from "@prisma/orm-target-postgres/target/codecs";
import { pgEnum } from "@prisma/orm-target-postgres/target/data-types";
import { type EnumNames } from "./contract-source";
import { DAY_CODEC_ID, dayDescriptor } from "./day-type";

const CODEC_ID = "zoonk/enum@1";
const TRAITS = ["equality", "order"] as const;

type EnumParams = { readonly typeName: string };

/** Prisma 8 reads an enum as the database spells it (`worked_example`); our code and API say `workedExample`. */
class EnumCodec extends CodecImpl<typeof CODEC_ID, typeof TRAITS, string, string> {
  private readonly names: ReadonlyMap<string, string>;
  private readonly stored: ReadonlyMap<string, string>;

  constructor(descriptor: EnumDescriptor, params: EnumParams, enumNames: EnumNames) {
    super(descriptor, pgEnum, params);
    const names = Object.entries(enumNames[params.typeName] ?? {});
    this.names = new Map(names);
    this.stored = new Map(names.map(([stored, name]) => [name, stored]));
  }

  async toWire(value: string) {
    return this.stored.get(value) ?? value;
  }

  async fromWire(wire: string) {
    return this.names.get(wire) ?? wire;
  }

  fromDataTypeValue({ value }: DataTypeValue<string>) {
    return this.names.get(value) ?? value;
  }

  toDataTypeValue(value: string) {
    return this.dataTypeValueOf(this.stored.get(value) ?? value);
  }
}

class EnumDescriptor extends PostgresCodecDescriptor<EnumParams> {
  readonly codecId = CODEC_ID;
  readonly dataType = pgEnum.id;
  readonly enumRefusal = "Declare the column's type with native_enum.";
  readonly jsonType = "string";
  readonly paramsSchema = pgEnumDescriptor.paramsSchema;
  readonly traits = TRAITS;
  private readonly enumNames: EnumNames;
  private readonly allNames: ReadonlyMap<string, string>;

  constructor(enumNames: EnumNames) {
    super();
    this.enumNames = enumNames;
    this.allNames = new Map(Object.values(enumNames).flatMap((names) => Object.entries(names)));
  }

  protected jsonProjection(expression: ProjectionExpr) {
    return expression;
  }

  /** Prisma asks for a value's type without its enum, so a stored value has one name in every enum. */
  override readonly renderValueLiteral = (value: JsonValue) =>
    renderTsLiteral(typeof value === "string" ? (this.allNames.get(value) ?? value) : value);

  factory(params: EnumParams) {
    return () => new EnumCodec(this, params, this.enumNames);
  }

  columnFromEntity(entity: unknown) {
    return pgEnumDescriptor.columnFromEntity(entity);
  }
}

const component = {
  familyId: "sql",
  id: "zoonk",
  kind: "extension",
  targetId: "postgres",
  version: "1.0.0",
} as const;

const create = () => ({ familyId: "sql", targetId: "postgres" }) as const;

/** For `prisma.config.ts`: lets the contract type a column as `zoonk.Enum(StepKind)` or `zoonk.Day`. */
export function columnTypesForContract(enumNames: EnumNames) {
  const codecDescriptors = definePostgresCodecs([dayDescriptor, new EnumDescriptor(enumNames)]);

  return {
    ...component,
    authoring: {
      type: {
        zoonk: {
          Day: { kind: "typeConstructor", output: { codecId: DAY_CODEC_ID } },
          Enum: {
            entityRefArg: { entityKind: "native_enum", index: 0 },
            kind: "typeConstructor",
            output: { codecId: CODEC_ID },
          },
        },
      },
    },
    create,
    types: {
      codecTypes: {
        codecDescriptors,
        import: {
          alias: "ZoonkTypes",
          named: "CodecTypes",
          package: "@zoonk/db/column-types/codec-types",
        },
      },
    },
  } as const;
}

/** For the client. */
export function columnTypesForClient(enumNames: EnumNames) {
  const codecDescriptors = definePostgresCodecs([dayDescriptor, new EnumDescriptor(enumNames)]);

  return {
    ...component,
    codecs: () => codecDescriptors,
    create,
    types: { codecTypes: { codecDescriptors } },
  } as const;
}
