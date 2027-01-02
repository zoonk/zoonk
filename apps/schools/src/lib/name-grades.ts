type Named = { key: string; name: string };

export function nameGradeRange(first: string, last: string): string {
  return first === last ? first : `${first} –\u2060\u00A0${last}`;
}

/**
 * A run of grades by its ends, "Kindergarten – Grade 8", and any others by their names. `every` is the
 * school's own order.
 */
export function nameGrades({
  every,
  grades,
  locale,
}: {
  every: readonly Named[];
  grades: readonly string[];
  locale: string;
}): string {
  const runs = every.reduce<Named[][]>((found, grade, index) => {
    if (!grades.includes(grade.key)) {
      return found;
    }

    const last = found.at(-1);

    if (last && last.at(-1)?.key === every[index - 1]?.key) {
      last.push(grade);
    } else {
      found.push([grade]);
    }

    return found;
  }, []);

  const names = runs.map((run) => {
    const [first, last] = [run.at(0)?.name ?? "", run.at(-1)?.name ?? ""];
    return nameGradeRange(first, last);
  });

  return new Intl.ListFormat(locale, { type: "unit" }).format(names);
}
