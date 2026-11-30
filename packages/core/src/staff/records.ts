import { staffCountSchema, staffGetSchema, staffGroupSchema, staffListSchema } from "./input";
import {
  requireStaffModel,
  staffDelegate,
  staffGroupBy,
  staffId,
  staffOrder,
  staffSelect,
  staffSum,
  staffWhere,
} from "./query";
import { staffRead, staffTransaction } from "./read";
import { serializeStaffValue } from "./serialize";

export function getStaffRecord(input: unknown) {
  return staffRead<{ record: unknown }, ReturnType<typeof staffGetSchema.parse>>({
    call: { verb: "get" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffId({ id: parsed.id, model });

      const record = await staffTransaction((client) =>
        staffDelegate({ client, model }).findUnique({
          select: staffSelect({ fields: parsed.fields, model }),
          where,
        }),
      );

      if (record === null) {
        return { message: `No ${model.name} with that id.`, rows: 0, status: "notFound" };
      }

      return { data: { record: serializeStaffValue(record) }, rows: 1 };
    },
    schema: staffGetSchema,
  });
}

export function listStaffRecords(input: unknown) {
  return staffRead({
    call: { verb: "list" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffWhere({ filters: parsed.where, model });
      const orderBy = staffOrder({ model, orderBy: parsed.orderBy });

      const records = await staffTransaction((client) =>
        staffDelegate({ client, model }).findMany({
          orderBy,
          select: staffSelect({ fields: parsed.fields, model }),
          skip: parsed.offset,
          take: parsed.limit + 1,
          where,
        }),
      );

      return {
        data: {
          hasMore: records.length > parsed.limit,
          records: serializeStaffValue(records.slice(0, parsed.limit)),
        },
        rows: Math.min(records.length, parsed.limit),
      };
    },
    schema: staffListSchema,
  });
}

export function countStaffRecords(input: unknown) {
  return staffRead<{ count: number; sum?: unknown }, ReturnType<typeof staffCountSchema.parse>>({
    call: { verb: "count" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffWhere({ filters: parsed.where, model });

      const summed = staffSum({ model, sum: parsed.sum });

      if (!parsed.sum) {
        const count = await staffTransaction((client) =>
          staffDelegate({ client, model }).count({ where }),
        );

        return { data: { count }, rows: count };
      }

      const totals = await staffTransaction((client) =>
        staffDelegate({ client, model }).aggregate({ _count: true, ...summed, where }),
      );

      const count = Number(totals._count);

      return {
        data: { count, sum: serializeStaffValue(readSum(totals, parsed.sum)) },
        rows: count,
      };
    },
    schema: staffCountSchema,
  });
}

/** The total of a summed field; null when no row has a value. */
function readSum(totals: Record<string, unknown>, field: string): unknown {
  const sums = totals._sum;
  return sums && typeof sums === "object" ? (Reflect.get(sums, field) ?? null) : null;
}

/** How many records match per value of one field, the largest groups first. */
export function groupStaffRecords(input: unknown) {
  return staffRead({
    call: { verb: "group" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffWhere({ filters: parsed.where, model });

      const groupBy = {
        ...staffGroupBy({ by: parsed.by, model }),
        ...staffSum({ model, sum: parsed.sum }),
      };

      const groups = await staffTransaction((client) =>
        staffDelegate({ client, model }).groupBy({
          ...groupBy,
          skip: parsed.offset,
          take: parsed.limit + 1,
          where,
        }),
      );

      return {
        data: {
          groups: serializeStaffValue(
            groups
              .slice(0, parsed.limit)
              .map((group) => ({
                count: group._count,
                ...(parsed.sum ? { sum: readSum(group, parsed.sum) } : {}),
                value: group[parsed.by],
              })),
          ),
          hasMore: groups.length > parsed.limit,
        },
        rows: Math.min(groups.length, parsed.limit),
      };
    },
    schema: staffGroupSchema,
  });
}
