import { CastExpr, type ProjectionExpr } from "@prisma/orm-family-sql/relational-core/ast";
import {
  CodecImpl,
  type DataTypeValue,
  renderTsLiteral,
} from "@prisma/orm-framework/components/codec";
import { type JsonValue } from "@prisma/orm-framework/contract/types";
import { PostgresCodecDescriptor } from "@prisma/orm-target-postgres/target/codec-descriptor";
import { pgDate } from "@prisma/orm-target-postgres/target/data-types";

export const DAY_CODEC_ID = "zoonk/day@1";
const TRAITS = ["equality", "order"] as const;

const toDay = (text: string) => new Date(`${text}T00:00:00.000Z`);
const toText = (day: Date) => day.toISOString().slice(0, 10);

/** A date with no time, as midnight UTC: what our calendar code reads and writes. Prisma 8 reads it as text. */
class DayCodec extends CodecImpl<typeof DAY_CODEC_ID, typeof TRAITS, string, Date> {
  async toWire(value: Date) {
    return toText(value);
  }

  /** The driver parses a date as midnight in the server's own time zone. */
  async fromWire(wire: Date | string) {
    return typeof wire === "string"
      ? toDay(wire)
      : new Date(Date.UTC(wire.getFullYear(), wire.getMonth(), wire.getDate()));
  }

  fromDataTypeValue({ value }: DataTypeValue<string>) {
    return toDay(value);
  }

  toDataTypeValue(value: Date) {
    return this.dataTypeValueOf(toText(value));
  }
}

class DayDescriptor extends PostgresCodecDescriptor {
  readonly codecId = DAY_CODEC_ID;
  readonly dataType = pgDate.id;
  readonly jsonType = "string";
  readonly paramsSchema = undefined;
  readonly traits = TRAITS;

  protected jsonProjection(expression: ProjectionExpr) {
    return CastExpr.as(expression, "text");
  }

  override renderValueLiteral(value: JsonValue) {
    return renderTsLiteral(value);
  }

  factory() {
    return () => new DayCodec(this, pgDate);
  }
}

export const dayDescriptor = new DayDescriptor();
