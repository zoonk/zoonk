import SwiftUI

/// People as bare faces: a press opens them, or picks them for a message or a goal. Attendance, where a
/// press says something of a child, has cards (`FaceTile`). A ring or a check is theirs, and a dot waits
/// for you.
struct FaceWall: View {
  struct Person: Identifiable {
    let id: String
    let name: ShownName
    var share: Double?
    var keepsRing = false
    var isDone = false
    var hasDot = false
    var dotTone = PersonFace.DotTone.new
    /// Nil where a press opens them.
    var isPicked: Bool?
    var keepsGround = false
    /// One small thing under the name, such as a day.
    var detail: String?
    var notes = TileNotes()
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
            .accessibilityAddTraits(person.isPicked == true ? [.isButton, .isSelected] : .isButton)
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
    ([person.notes.number?.formatted(), person.name.full, person.said, person.detail]
      .compactMap(\.self) + person.notes.alerts).joined(separator: ", ")
  }

  private func face(_ person: Person) -> some View {
    VStack(spacing: 8) {
      PersonFace(
        person: FacePerson(id: person.id, initials: person.name.initials), size: 52,
        share: person.share, keepsRing: person.keepsRing, isDone: person.isDone,
        hasDot: person.hasDot, dotTone: person.dotTone, isPicked: person.isPicked == true,
        keepsGround: person.keepsGround)
      VStack(spacing: 2) {
        Text(verbatim: person.name.short)
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(person.isDone ? .mutedForeground : Color(.foreground))
          .lineLimit(2)
        if let detail = person.detail ?? person.notes.number?.formatted() {
          Text(verbatim: detail).typeStyle(.data).foregroundStyle(.mutedForeground)
        }
        // The student's own page has all of it.
        if !person.notes.alerts.isEmpty {
          AlertWords(words: person.notes.alerts.joined(separator: ", "))
            .lineLimit(4)
        }
      }
      .multilineTextAlignment(.center)
    }
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .contentShape(.rect)
  }
}
