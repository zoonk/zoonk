import { type Criterion } from "@/lib/types";

export const TEACHES_ITEM_CRITERION: Criterion = {
  expectations:
    "Take the official item apart into everything its text asks and find the moment students do each piece. Notice a piece nobody does, one replaced by something easier, and a method the item rules out.",
  id: "teachesItem",
  label: "Teaches what the item asks",
};

export const FITS_STUDENTS_CRITERION: Criterion = {
  expectations:
    "Read what students see and hear as one of them, a slow reader who doubts they're good at this. Notice a word they'd skip, a case from an adult's life, anything babyish, and a line that would make them feel stupid.",
  id: "fitsStudents",
  label: "Written for students that age",
};
