import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { Toggle } from "@zoonk/ui/components/toggle";

/** One of these students, by a tap on their name. */
export function StudentToggles({
  enrollmentId,
  onPick,
  students,
}: {
  enrollmentId: string | null;
  onPick: (enrollmentId: string) => void;
  students: TestPage["students"];
}) {
  return students.map((student) => (
    <Toggle
      key={student.enrollmentId}
      onPressedChange={() => onPick(student.enrollmentId)}
      pressed={student.enrollmentId === enrollmentId}
      size="lg"
      variant="outline"
    >
      {student.name.short}
    </Toggle>
  ));
}
