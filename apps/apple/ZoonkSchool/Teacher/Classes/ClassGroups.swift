import Foundation
import ZoonkSchoolsAPI

/// One class in the list.
struct ClassLine: Hashable, Identifiable {
  let id: String
  let name: String
  /// What a teacher has there, or for whoever runs the school, who teaches it.
  let about: String?
  let students: Int
  /// When its teacher has it next.
  var next: String?
}

struct ClassGroup: Hashable, Identifiable {
  let name: String?
  let lines: [ClassLine]

  var id: [String] { lines.map(\.id) }
}

/// What somebody teaches in a class. Whoever teaches it nearly everything has the class, and no list
/// of subjects.
func taughtFacts(_ names: [String]) -> String? {
  names.isEmpty || names.count >= 3 ? nil : names.joined(separator: ", ")
}

/// The first names, and how many others there are: "Prices with decimals, Scale a recipe +3".
func nameSome(_ names: [String], most: Int) -> String? {
  let more = names.count - most
  let shown = names.prefix(most).joined(separator: ", ")
  return names.isEmpty ? nil : more > 0 ? "\(shown) +\(more)" : shown
}

extension SchoolClasses {
  /// A teacher sees their classes with what they teach there. Everyone else sees every class, under
  /// its grade. As the web's `toClassGroups`.
  func groups(yours: String, nobody: String) -> [ClassGroup] {
    let mine = classes.filter { $0.subjects.contains(where: \.isMine) }.map(ownLine)
    let others = classes.filter { !$0.subjects.contains(where: \.isMine) }
    var grades: [[String]] = []
    for one in others where !grades.contains(one.gradeKeys) { grades.append(one.gradeKeys) }
    let byGrade = grades.enumerated()
      .sorted { (order(of: $0.element), $0.offset) < (order(of: $1.element), $1.offset) }
      .map { _, keys in
        ClassGroup(
          name: name(ofGrades: keys),
          lines: others.filter { $0.gradeKeys == keys }.map {
            ClassLine(
              id: $0.id, name: $0.name, about: nameSome($0.teachers, most: 3) ?? nobody,
              students: Int($0.students))
          })
      }

    return (mine.isEmpty ? [] : [ClassGroup(name: byGrade.isEmpty ? nil : yours, lines: mine)])
      + byGrade
  }

  private func ownLine(of one: ClassesPayloadPayload) -> ClassLine {
    ClassLine(
      id: one.id, name: one.name,
      about: taughtFacts(one.subjects.filter(\.isMine).map { name(ofSubject: $0.key) }),
      students: Int(one.students),
      next: today.flatMap { today in
        one.next.map { SchoolDay.dayAndTime($0.day, at: $0.starts, today: today) }
      })
  }

  /// A university has one grade, which tells no class from another.
  private func name(ofGrades keys: [String]) -> String {
    grades.count < 2
      ? ""
      : grades.filter { keys.contains($0.key) }
        .map { SchoolSubject.name($0.name.additionalProperties, in: languages) }.joinedFacts()
  }

  private func order(of keys: [String]) -> Int {
    keys.compactMap { key in grades.firstIndex { $0.key == key } }.min() ?? .max
  }

  /// The title of a course the class took, or the place's own word.
  private func name(ofSubject key: String) -> String {
    let course = key.split(separator: ":", maxSplits: 1).last.map(String.init) ?? key
    return titles.additionalProperties[course]
      ?? subjects.first { $0.key == key }
      .map { SchoolSubject.name($0.name.additionalProperties, in: languages) } ?? key
  }
}
