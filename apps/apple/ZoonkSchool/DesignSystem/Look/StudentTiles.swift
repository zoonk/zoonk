import SwiftUI

/// What a face's tile says around it: what everybody with them must know, one quiet line for a grown-up
/// and their number in the class.
struct TileNotes {
  var alerts: [String] = []
  var line: String?
  var number: Int?
}

/// A class as tiles that open each student.
struct StudentTiles: View {
  struct Student: Identifiable {
    let id: String
    let name: ShownName
    var notes = TileNotes()
    let open: () -> Void
  }

  let students: [Student]

  private let width = FaceWidth()

  var body: some View {
    FaceGrid(faceWidth: width.value) {
      ForEach(students) { student in
        FaceTile(id: student.id, name: student.name, notes: student.notes, action: student.open)
      }
    }
  }
}

/// Everybody with one thing, each as a face: a ring or a check is theirs, a dot waits for you.
struct FaceWall: View {
  struct Person: Identifiable {
    let id: String
    let name: ShownName
    var share: Double?
    var isDone = false
    var hasDot = false
    /// One small thing under the name, such as a day.
    var detail: String?
    /// What its marks say, for VoiceOver.
    var said: String?
    var open: (() -> Void)?
  }

  let people: [Person]

  private let width = FaceWidth()

  var body: some View {
    FaceGrid(faceWidth: width.value, gap: 12) {
      ForEach(people) { person in
        if let open = person.open {
          Button(action: open) { face(person) }.buttonStyle(.press)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: words(person)))
            .accessibilityAddTraits(.isButton)
            .accessibilityAction(.default, open)
        } else {
          face(person)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: words(person)))
        }
      }
    }
  }

  private func words(_ person: Person) -> String {
    [person.name.full, person.said, person.detail].compactMap(\.self).joined(separator: ", ")
  }

  private func face(_ person: Person) -> some View {
    VStack(spacing: 8) {
      PersonFace(
        person: FacePerson(id: person.id, initials: person.name.initials), size: 52,
        share: person.share, isDone: person.isDone, hasDot: person.hasDot)
      VStack(spacing: 2) {
        Text(verbatim: person.name.short)
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(person.isDone ? .mutedForeground : Color(.foreground))
          .lineLimit(2)
        if let detail = person.detail {
          Text(verbatim: detail).typeStyle(.data).foregroundStyle(.mutedForeground)
        }
      }
      .multilineTextAlignment(.center)
    }
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .contentShape(.rect)
  }
}
