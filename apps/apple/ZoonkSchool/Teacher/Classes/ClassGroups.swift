import Foundation
import ZoonkSchoolsAPI

/// The classes of a grade, or of several taught together.
struct ClassGrade: Identifiable {
  struct One: Identifiable {
    let id: String
    let name: String
    let teachers: String
  }

  let id: String
  /// Nothing at a university, whose one grade tells no class from another.
  let name: String
  let classes: [One]
}

/// The first names, and how many others there are: "Prices with decimals, Scale a recipe +3".
func nameSome(_ names: [String], most: Int) -> String? {
  let more = names.count - most
  let shown = names.prefix(most).joined(separator: ", ")
  return names.isEmpty ? nil : more > 0 ? "\(shown) +\(more)" : shown
}

extension SchoolClasses {
  /// The ones somebody doesn't teach, under their grades. One with no subject yet has nothing for
  /// `nobody` to teach.
  func grades(nobody: String) -> [ClassGrade] {
    let others = classes.filter { !$0.subjects.contains(where: \.isMine) }
    var keys: [[String]] = []
    for one in others where !keys.contains(one.gradeKeys) { keys.append(one.gradeKeys) }

    return keys.enumerated()
      .sorted { (order(of: $0.element), $0.offset) < (order(of: $1.element), $1.offset) }
      .map { _, keys in
        ClassGrade(
          id: keys.joined(separator: ","), name: name(ofGrades: keys),
          classes: others.filter { $0.gradeKeys == keys }.map {
            .init(
              id: $0.id, name: $0.name,
              teachers: nameSome($0.teachers, most: 2) ?? ($0.subjects.isEmpty ? "" : nobody))
          })
      }
  }

  private func name(ofGrades keys: [String]) -> String {
    grades.count < 2
      ? ""
      : grades.filter { keys.contains($0.key) }
        .map { SchoolSubject.name($0.name.additionalProperties, in: languages) }.joinedFacts()
  }

  private func order(of keys: [String]) -> Int {
    keys.compactMap { key in grades.firstIndex { $0.key == key } }.min() ?? .max
  }
}
