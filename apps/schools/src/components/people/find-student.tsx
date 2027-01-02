"use client";

import { type FoundStudent } from "@/lib/people-actions";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useState } from "react";
import { StudentNameField } from "./student-name-field";
import { useFoundStudents } from "./use-found-students";

/** A student looked for by name, in a sheet that says what for: type a part of it, then press whose it is. */
export function FindStudent({
  exceptId,
  getOpen,
  schoolId,
}: {
  /** Whoever the page is about, who is never the answer. */
  exceptId?: string;
  getOpen: (student: FoundStudent) => { href: string } | { onClick: () => void };
  schoolId: string;
}) {
  const [query, setQuery] = useState("");
  const found = useFoundStudents({ query, schoolId });

  return (
    <div className="flex min-h-72 flex-col gap-3">
      <StudentNameField onChange={setQuery} value={query} />
      <ListGroup>
        {found
          .filter(({ id }) => id !== exceptId)
          .map((student) => (
            <PictureRow
              art={<PersonFace isNamed person={student} size="100cqw" />}
              key={student.id}
              open={getOpen(student)}
              title={student.name}
            >
              {student.about}
            </PictureRow>
          ))}
      </ListGroup>
    </div>
  );
}
