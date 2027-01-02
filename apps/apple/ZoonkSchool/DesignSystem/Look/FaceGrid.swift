import SwiftUI

/// A class's faces: four across on a phone, as many as seven on a wide screen, and fewer when the
/// words are large.
struct FaceGrid<Content: View>: View {
  let faceWidth: Double
  var gap = 6.0
  @ViewBuilder let content: Content

  var body: some View {
    EvenGrid(across: gap, gap: gap, least: faceWidth, columns: 2...7) { content }
  }
}

/// What a face's tile says around it: what everybody with them must know, one quiet line for a grown-up
/// and their number in the class.
struct TileNotes {
  var alerts: [String] = []
  var line: String?
  var number: Int?
}

/// A health alert, as its mark and words.
struct AlertWords: View {
  let words: String
  var style = TypeStyle.small

  var body: some View {
    Text("\(Image(systemName: "exclamationmark.triangle")) \(Text(verbatim: words))")
      .typeStyle(style.weight(.medium))
      .foregroundStyle(.warningText)
  }
}

/// One student to tap. `note` says to VoiceOver what `mark` and the warning draw in the corners.
struct FaceTile: View {
  enum Tone {
    case outline, plain, solid
  }

  /// Whose ground is theirs on every page.
  let id: String
  let name: ShownName
  var notes = TileNotes()
  var tone = Tone.plain
  var isOn = false
  var note = ""
  var mark: String?
  let action: () -> Void

  @Environment(\.colorScheme) private var colorScheme

  var body: some View {
    Button(action: action) {
      VStack(spacing: 4) {
        PersonFace(person: FacePerson(id: id, initials: name.initials))
        Text(verbatim: name.short)
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(foreground)
          .lineLimit(2)
        if let line = notes.line {
          Text(verbatim: line)
            .typeStyle(.small)
            .foregroundStyle(tone == .solid ? foreground : .mutedForeground)
            .lineLimit(2)
        }
        ForEach(notes.alerts, id: \.self) { alert in
          AlertWords(words: alert)
            // A filled tile is as light or dark as the other mode's page.
            .environment(
              \.colorScheme, tone == .solid ? (colorScheme == .dark ? .light : .dark) : colorScheme)
        }
      }
      .multilineTextAlignment(.center)
      .padding(.horizontal, 4)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 64, maxHeight: .infinity, alignment: .top)
      .overlay(alignment: .topTrailing) {
        if let mark {
          Image(systemName: mark)
            .typeStyle(.smallButton)
            .foregroundStyle(foreground)
            .padding(6)
        }
      }
      .overlay(alignment: .topLeading) {
        if let number = notes.number {
          Text(number, format: .number)
            .typeStyle(.small.monospaced())
            .foregroundStyle(tone == .solid ? foreground : .mutedForeground)
            .padding(6)
        }
      }
    }
    .buttonStyle(FaceTileStyle(tone: tone))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: words))
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
    .accessibilityAction(.default, action)
    .keepsOwnHeight(!notes.alerts.isEmpty)
  }

  private var words: String {
    let said = [notes.number?.formatted(), name.full, notes.line, note].compactMap(\.self)
    return (said + notes.alerts).filter { !$0.isEmpty }.joined(separator: ", ")
  }

  private var foreground: Color {
    tone == .solid ? Color(.background) : Color(.foreground)
  }
}

private struct FaceTileStyle: ButtonStyle {
  let tone: FaceTile.Tone

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    configuration.label
      .background(fill, in: shape)
      .overlay {
        if tone == .outline { shape.strokeBorder(Color(.foreground), lineWidth: 2) }
      }
      .contentShape(shape)
      .opacity(configuration.isPressed ? 0.7 : 1)
  }

  private var fill: Color {
    switch tone {
    case .outline: Color(.background)
    case .plain: Color.muted.opacity(0.6)
    case .solid: Color(.foreground)
    }
  }
}

/// The width a face asks for, which grows with its words.
struct FaceWidth: DynamicProperty {
  @ScaledMetric(relativeTo: .footnote) var value = 74.0
}
