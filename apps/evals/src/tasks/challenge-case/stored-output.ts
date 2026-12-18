type StoredRecord = Record<string, unknown>;

function isStoredRecord(value: unknown): value is StoredRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readOldNote(notes: unknown): StoredRecord | undefined {
  const list = Array.isArray(notes) ? notes.filter((note) => isStoredRecord(note)) : [];
  const picked = list.find((note) => note.kind === "improve") ?? list[0];

  if (!picked) {
    return undefined;
  }

  const { kind: _kind, skill: _skill, ...note } = picked;
  return note;
}

function readOldChoice(choice: unknown): unknown {
  if (!isStoredRecord(choice) || !("notes" in choice)) {
    return choice;
  }

  const { effects: _effects, notes, ...rest } = choice;
  return { ...rest, note: readOldNote(notes) };
}

function readOldNode(node: unknown): unknown {
  if (!isStoredRecord(node) || !Array.isArray(node.choices)) {
    return node;
  }

  const choices: unknown[] = node.choices;
  return { ...node, choices: choices.map((choice) => readOldChoice(choice)) };
}

/**
 * The control bank and saved outputs keep cases written before cases played one screen at a
 * time: a variant, a deadline, meters and skills, and choices with meter effects and a list of
 * notes. Each choice keeps its note to improve, else its first.
 */
export function readStoredChallengeOutput(value: unknown): unknown {
  if (!isStoredRecord(value) || !Array.isArray(value.nodes)) {
    return value;
  }

  const {
    deadline: _deadline,
    meters: _meters,
    skills: _skills,
    variant: _variant,
    ...rest
  } = value;

  const nodes: unknown[] = value.nodes;
  return { ...rest, nodes: nodes.map((node) => readOldNode(node)) };
}
