import { CODE_COLUMNS, type Paper } from "../layout-sheet.ts";

/** What a printed sheet says about itself. None of it names a student. */
export type SheetCode = {
  /** Below 128. */
  page: number;
  paper: Paper;
  /** Below 2 ** 24. */
  student: number;
  /** Below 2 ** 48. */
  test: number;
  /** Below 256. */
  version: number;
};

const DATA = 11;
const CHECKED = DATA + 2;
const REPAIR = 8;
const LENGTH = CHECKED + REPAIR;
const MAX_REPAIRS = REPAIR / 2;

/** The code's cells row by row, true for ink. Up to 4 of its 21 bytes can be hidden or stained. */
export function encodeSheetCode(code: SheetCode): boolean[] {
  const data = [
    ...toBytes({ bytes: 6, name: "test", value: code.test }),
    ...toBytes({ bytes: 3, name: "student", value: code.student }),
    ...toBytes({ bytes: 1, name: "version", value: code.version }),
    ...toBytes({ bytes: 1, name: "page", value: code.page * 2 + Number(code.paper === "letter") }),
  ];

  const checked = [...data, ...checksum(data)];

  return [...checked, ...repairBytes(checked)]
    .flatMap((byte) => Array.from({ length: 8 }, (_, bit) => ((byte >> (7 - bit)) & 1) === 1))
    .map((isInk, at) => isInk !== isFlipped(at));
}

export function decodeSheetCode(cells: readonly boolean[]): SheetCode | null {
  const received = Array.from({ length: LENGTH }, (_, byte) =>
    cells
      .slice(byte * 8, byte * 8 + 8)
      .reduce((value, isInk, bit) => value * 2 + Number(isInk !== isFlipped(byte * 8 + bit)), 0),
  );

  const whole = repair(received);

  if (!whole) {
    return null;
  }

  const data = whole.slice(0, DATA);
  const check = checksum(data);

  if (check[0] !== whole[DATA] || check[1] !== whole[DATA + 1]) {
    return null;
  }

  const last = data[10]!;

  return {
    page: last >> 1,
    paper: last % 2 === 1 ? "letter" : "a4",
    student: fromBytes(data.slice(6, 9)),
    test: fromBytes(data.slice(0, 6)),
    version: data[9]!,
  };
}

/** Breaks up runs of zeros, so the code never has a large empty or solid part. */
function isFlipped(at: number) {
  const column = at % CODE_COLUMNS;
  const row = Math.floor(at / CODE_COLUMNS);

  return (column + row) % 2 === 0;
}

function toBytes({ bytes, name, value }: { bytes: number; name: string; value: number }) {
  if (!Number.isInteger(value) || value < 0 || value >= 256 ** bytes) {
    throw new RangeError(
      `A sheet's ${name} is a whole number below ${256 ** bytes}, not ${value}.`,
    );
  }

  return Array.from({ length: bytes }, (_, i) => Math.floor(value / 256 ** (bytes - 1 - i)) % 256);
}

function fromBytes(bytes: number[]) {
  return bytes.reduce((value, byte) => value * 256 + byte, 0);
}

/** CRC-16/CCITT. */
function checksum(data: number[]) {
  let sum = 65_535;

  for (const byte of data) {
    sum ^= byte << 8;

    for (let bit = 0; bit < 8; bit++) {
      sum = ((sum << 1) ^ ((sum & 32_768) === 0 ? 0 : 4129)) & 65_535;
    }
  }

  return [sum >> 8, sum & 255];
}

/** Reed-Solomon over bytes, with the field QR codes use. */
const { exponents, logarithms } = makeField();

function makeField() {
  const powers = new Uint8Array(512);
  const logs = new Uint8Array(256);
  let value = 1;

  for (let i = 0; i < 255; i++) {
    powers[i] = value;
    powers[i + 255] = value;
    logs[value] = i;
    value = value & 128 ? (value << 1) ^ 285 : value << 1;
  }

  return { exponents: powers, logarithms: logs };
}

function multiply(a: number, b: number) {
  return a === 0 || b === 0 ? 0 : exponents[logarithms[a]! + logarithms[b]!]!;
}

function inverse(a: number) {
  return exponents[255 - logarithms[a]!]!;
}

/** Highest power first. */
function evaluate(polynomial: readonly number[], x: number) {
  return polynomial.reduce((value, term) => multiply(value, x) ^ term, 0);
}

const GENERATOR = makeGenerator();

/** The product of (x - root) over the first powers, highest power first. */
function makeGenerator() {
  const generator = new Uint8Array(REPAIR + 1);
  generator[0] = 1;

  for (let i = 0; i < REPAIR; i++) {
    for (let at = i + 1; at > 0; at--) {
      generator[at]! ^= multiply(generator[at - 1]!, exponents[i]!);
    }
  }

  return generator;
}

function repairBytes(message: number[]) {
  const rest = [...message, ...Array.from({ length: REPAIR }, () => 0)];

  for (let i = 0; i < message.length; i++) {
    const factor = rest[i]!;

    for (const [at, term] of GENERATOR.entries()) {
      rest[i + at]! ^= multiply(term, factor);
    }
  }

  return rest.slice(message.length);
}

/** Tries every way the bytes could be wrong in up to 4 places (Peterson, Gorenstein, Zierler). */
function repair(received: number[]): number[] | null {
  const syndromes = Array.from({ length: REPAIR }, (_, i) => evaluate(received, exponents[i]!));

  if (syndromes.every((syndrome) => syndrome === 0)) {
    return received;
  }

  for (let count = MAX_REPAIRS; count > 0; count--) {
    const locator = solve(
      Array.from({ length: count }, (_, row) => syndromes.slice(row, row + count + 1)),
    );

    if (locator) {
      return repairAt({ locator, received, syndromes });
    }
  }

  return null;
}

function repairAt({
  locator,
  received,
  syndromes,
}: {
  locator: number[];
  received: number[];
  syndromes: number[];
}) {
  // The locator's roots are the powers of the wrong places, counted from the last byte.
  const polynomial = [1, ...locator.toReversed()];

  const places = Array.from({ length: LENGTH }, (_, power) => power).filter(
    (power) => evaluate(polynomial, exponents[power]!) === 0,
  );

  if (places.length !== locator.length) {
    return null;
  }

  const sizes = solve(
    places.map((_, row) => [
      ...places.map((power) => exponents[(power * row) % 255]!),
      syndromes[row]!,
    ]),
  );

  if (!sizes) {
    return null;
  }

  const whole = received.map((byte, at) => byte ^ (sizes[places.indexOf(LENGTH - 1 - at)] ?? 0));

  return Array.from({ length: REPAIR }, (_, i) => evaluate(whole, exponents[i]!)).every(
    (syndrome) => syndrome === 0,
  )
    ? whole
    : null;
}

/** Gauss elimination in the byte field. The last column is the right-hand side. */
function solve(rows: number[][]): number[] | null {
  const table = rows.map((row) => [...row]);

  for (let column = 0; column < table.length; column++) {
    const pivot = table.findIndex((row, i) => i >= column && row[column] !== 0);

    if (pivot === -1) {
      return null;
    }

    const chosen = table[pivot]!;
    const scale = inverse(chosen[column]!);
    const pivotRow = chosen.map((value) => multiply(value, scale));
    table[pivot] = table[column]!;
    table[column] = pivotRow;

    for (const [i, row] of table.entries()) {
      if (i !== column && row[column] !== 0) {
        const factor = row[column]!;
        table[i] = row.map((value, at) => value ^ multiply(pivotRow[at]!, factor));
      }
    }
  }

  return table.map((row) => row.at(-1)!);
}
