import SwiftUI
import ZoonkSchoolsAPI

/// Students of a school by a name somebody types, theirs or their family's.
enum StudentSearch {
  private static let fewestLetters = 2

  static func asks(_ words: String) -> Bool { words.count >= fewestLetters }
}

typealias FoundStudent = FoundPeople.PeoplePayloadPayload

extension FoundPeople {
  /// In a class now, so there's a page of theirs to open.
  var students: [FoundStudent] {
    people.filter { $0.isStudent && !$0.hasLeft && !$0.classes.isEmpty }
  }
}

extension View {
  /// Asks once the typing pauses. What was found stays until the next answer.
  func looksForStudents(
    _ words: String, at schoolID: String, found: Binding<Resource<FoundPeople>?>
  ) -> some View {
    modifier(LooksForStudents(words: words, schoolID: schoolID, found: found))
  }
}

private struct LooksForStudents: ViewModifier {
  private static let pause = Duration.milliseconds(250)
  private static let mostLetters = 200

  @Environment(SchoolDependencies.self) private var dependencies

  let words: String
  let schoolID: String
  @Binding var found: Resource<FoundPeople>?

  func body(content: Content) -> some View {
    content
      .task(id: words) {
        guard StudentSearch.asks(words) else {
          found = nil
          return
        }
        try? await Task.sleep(for: Self.pause)
        guard !Task.isCancelled else { return }
        found =
          dependencies.teacher.writing.people[
            .init(schoolID: schoolID, typed: String(words.prefix(Self.mostLetters)))]
      }
      .loads(found.map { [$0] } ?? [], refreshable: false)
  }
}

/// Who it is, with their family's names and their class under it.
struct FoundStudentRow: View {
  let student: FoundStudent
  let title: String
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      ListRow(
        title,
        description: Text(
          verbatim: [student.family, student.classes.first?.name].compactMap(\.self)
            .joined(separator: ", "))
      ) {
        PersonFace(person: FacePerson(id: student.id, name: student.name), size: 44)
      }
      .disclosureChevron()
    }
    .tint(.primary)
  }
}
