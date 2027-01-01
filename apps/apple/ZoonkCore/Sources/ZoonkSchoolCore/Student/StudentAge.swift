/// How a page speaks to a student, by their age: the web's `student-ages.ts`. Somebody with no age is
/// in no class, and reads what an older child does.
extension SchoolPerson {
  /// Hears a page and reads none of it.
  public var isYoung: Bool { age.map { $0 <= 7 } ?? false }
  /// Nobody asks them to pick a character, and their class's week is drawn without any.
  public var isTeen: Bool { age.map { $0 >= 13 } ?? false }
  /// Nothing is worded or drawn for a child.
  public var isGrownUp: Bool { age.map { $0 >= 18 } ?? false }
}
