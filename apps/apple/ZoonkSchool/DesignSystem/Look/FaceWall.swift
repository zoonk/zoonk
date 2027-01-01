import SwiftUI

/// People as bare faces, which open them, where a card with a face (`FaceTile`) is to pick. A ring or a
/// check is theirs, and a dot waits for you.
struct FaceWall: View {
  struct Person: Identifiable {
    let id: String
    let name: ShownName
    var share: Double?
    var isDone = false
    var hasDot = false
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
    ([person.notes.number?.formatted(), person.name.full, person.said, person.detail]
      .compactMap(\.self) + person.notes.alerts).joined(separator: ", ")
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
        // The student's own page has all of it.
        if !person.notes.alerts.isEmpty {
          AlertWords(words: person.notes.alerts.formatted(.list(type: .and).locale(.appLanguage)))
            .lineLimit(2)
        }
      }
      .multilineTextAlignment(.center)
    }
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .overlay(alignment: .topLeading) {
      if let number = person.notes.number { TileNumber(number: number) }
    }
    .contentShape(.rect)
  }
}
