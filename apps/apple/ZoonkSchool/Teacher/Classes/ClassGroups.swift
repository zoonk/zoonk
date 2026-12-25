import Foundation
import ZoonkSchoolsAPI

/// One line: a class or, for a teacher, one subject of it.
struct ClassLine: Hashable, Identifiable {
  let classID: String
  let name: String
  let students: Int
  /// How far through its year the subject is. Nil where nobody counts it.
  var progress: Double?
  var subjectID: String?
  var subjectKey: String?
  var subjectName: String?

  var id: String { [classID, subjectID].compactMap(\.self).joined(separator: " ") }
}

struct ClassGroup: Hashable, Identifiable {
  let name: String?
  let lines: [ClassLine]

  var id: [String] { lines.map(\.id) }
}

extension SchoolClasses {
  /// Whoever teaches a class nearly everything has one class, not one for each subject.
  private static let wholeClass = 3

  /// A teacher sees each subject they teach. Everyone else sees every class, under its grade. As the
  /// web's `toClassGroups`.
  func groups(yours: String) -> [ClassGroup] {
    let mine = classes.flatMap(ownLines)
    let others = classes.filter { !$0.subjects.contains(where: \.isMine) }
    var grades: [[String]] = []
    for one in others where !grades.contains(one.gradeKeys) { grades.append(one.gradeKeys) }
    let byGrade = grades.enumerated()
      .sorted { (order(of: $0.element), $0.offset) < (order(of: $1.element), $1.offset) }
      .map { _, keys in
        ClassGroup(
          name: self.grades.filter { keys.contains($0.key) }
            .map { SchoolSubject.name($0.name.additionalProperties, in: languages) }.joinedFacts(),
          lines: others.filter { $0.gradeKeys == keys }.map(line))
      }

    return (mine.isEmpty ? [] : [ClassGroup(name: byGrade.isEmpty ? nil : yours, lines: mine)])
      + byGrade
  }

  private func ownLines(of one: ClassesPayloadPayload) -> [ClassLine] {
    let own = one.subjects.filter(\.isMine)

    if own.count >= Self.wholeClass {
      var line = line(one)
      line.progress = progress(own)
      return [line]
    }

    return own.map { subject in
      var line = line(one)
      line.progress = progress([subject])
      line.subjectID = subject.id
      line.subjectKey = subject.key
      line.subjectName = name(ofSubject: subject.key)
      return line
    }
  }

  private func line(_ one: ClassesPayloadPayload) -> ClassLine {
    ClassLine(classID: one.id, name: one.name, students: Int(one.students))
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

  private func progress(_ subjects: [ClassesPayloadPayload.SubjectsPayloadPayload]) -> Double? {
    let items = subjects.reduce(0) { $0 + $1.items }
    let taught = subjects.reduce(0) { $0 + min($1.taught, $1.items) }
    return items > 0 ? Double(taught) / Double(items) : nil
  }
}
