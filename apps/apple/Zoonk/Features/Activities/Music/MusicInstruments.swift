import SwiftUI

/// Says when the sound couldn't start, so silence isn't mistaken for a broken key.
struct MusicCanvas<Content: View>: View {
  let audio: MusicAudio
  @ViewBuilder let content: Content

  var body: some View {
    let soundNote =
      audio.isUnavailable
      ? String(
        localized: "The sound couldn’t load. You can still see every note.",
        table: "ActivitiesMusic"
      )
      : nil

    VStack(alignment: .leading, spacing: 12) {
      content

      if let soundNote {
        Text(soundNote)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .announcesStatus(soundNote)
  }
}

struct MusicSoundButton: View {
  let title: Text
  var isDisabled = false
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      HStack {
        Image(systemName: "speaker.wave.2")
          .accessibilityHidden(true)
        title
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .buttonStyle(.outline)
    .buttonBorderShape(.capsule)
    .disabled(isDisabled)
  }
}

struct NoteMark: View {
  @ScaledMetric(relativeTo: .caption2) private var size = 28

  let kind: NoteMarkKind
  let label: String
  /// A key narrower than the mark shrinks it, as main's does, so it stays inside its key.
  var maxSize: CGFloat = .infinity

  var body: some View {
    let side = min(size, maxSize)

    NoteName(name: label)
      .minimumScaleFactor(0.6)
      .lineLimit(1)
      .typeStyle(.meta.weight(.semibold).monospacedDigit())
      .foregroundStyle(textColor)
      .padding(2)
      .frame(width: side, height: side)
      .background(fill, in: .circle)
      .overlay {
        if let border {
          Circle()
            .strokeBorder(border, style: StrokeStyle(lineWidth: 2, dash: isDashed ? [3, 2] : []))
        }
      }
      .accessibilityHidden(true)
  }

  private var fill: Color {
    switch kind {
    case .correct: .success
    case .heard, .new: .vizAccent
    case .kept: .primary
    case .missed, .removed, .wrong: Color(.background)
    }
  }

  private var textColor: Color {
    switch kind {
    case .correct, .heard, .new, .kept: Color(.background)
    case .missed: .successText
    case .removed: .mutedForeground
    case .wrong: .destructiveText
    }
  }

  private var border: Color? {
    switch kind {
    case .missed: .success
    case .removed: .mutedForeground
    case .wrong: .destructive
    case .correct, .heard, .new, .kept: nil
    }
  }

  private var isDashed: Bool {
    kind == .missed || kind == .removed
  }
}

extension Color {
  /// A piano's keys keep their look in dark mode, as main's do: ivory turns a soft light gray so
  /// it doesn't glare, and the black keys stay black. No system color is a piano key.
  static let pianoWhiteKey = Color(
    uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 0.88, alpha: 1) : .white })
  static let pianoBlackKey = Color(
    uiColor: UIColor {
      $0.userInterfaceStyle == .dark
        ? UIColor(white: 0.04, alpha: 1) : UIColor(white: 0.09, alpha: 1)
    })
}

/// With a hardware keyboard it's one stop: the arrows move between keys and Return or Space presses
/// the focused one.
struct PianoKeyboard: View {
  @ScaledMetric(relativeTo: .caption) private var height = 150
  @FocusState private var isFocused: Bool
  @State private var focusedMidi: Int?
  @State private var width: CGFloat = 0

  let from: Int
  let to: Int
  let label: String
  let marks: [Int: NoteMarkKind]
  let nameOf: (Int) -> String
  let spokenNameOf: (Int) -> String
  var isPressed: (Int) -> Bool = { _ in false }
  /// Pressing a key toggles it; without it the keyboard only shows notes.
  var onPress: ((Int) -> Void)?

  /// Main's narrowest white key, one and a half marks wide, so a black key's mark stays readable
  /// as the text grows.
  @ScaledMetric(relativeTo: .caption2) private var narrowestKey = 42.0
  /// Main's tap width, so seven keys fit the card on a 360-point phone.
  private static let minimumTarget = 42.0
  private static let blackKeyShare: CGFloat = 0.62

  private var midis: [Int] { Array(from...to) }
  private var whiteKeys: [Int] { midis.filter { !MusicNotes.isBlackKey($0) } }

  var body: some View {
    let keyboardHeight = min(height, 220)
    let count = CGFloat(whiteKeys.count)

    Group {
      if count * Self.minimumTarget <= width {
        keys(width: width, height: keyboardHeight)
      } else {
        HorizontalScroll {
          keys(width: count * max(Self.minimumTarget, narrowestKey), height: keyboardHeight)
        }
      }
    }
    .focusable(onPress != nil)
    .focused($isFocused)
    .focusEffectDisabled()
    .onKeyPress(keys: [.leftArrow, .rightArrow, .return, .space]) { press in
      onPress == nil ? .ignored : handleKey(press.key)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
    .accessibilityHidden(onPress == nil)
    // Without presses its keys say nothing VoiceOver can act on, so it reads as one line: its label.
    .overlay {
      if onPress == nil {
        Color.clear
          .accessibilityElement()
          .accessibilityLabel(label)
      }
    }
    .frame(height: keyboardHeight)
    .frame(maxWidth: .infinity)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
  }

  private func keys(width: CGFloat, height: CGFloat) -> some View {
    let whiteWidth = width / CGFloat(max(whiteKeys.count, 1))

    return ZStack(alignment: .topLeading) {
      HStack(spacing: 0) {
        ForEach(whiteKeys, id: \.self) { midi in
          key(midi, isBlack: false, markRoom: whiteWidth)
            .frame(width: whiteWidth)
        }
      }

      ForEach(midis.filter(MusicNotes.isBlackKey), id: \.self) { midi in
        let whitesBefore = whiteKeys.filter { $0 < midi }.count
        let blackWidth = whiteWidth * Self.blackKeyShare

        let target = onPress == nil ? blackWidth : max(min(44, whiteWidth), blackWidth)

        key(midi, isBlack: true, markRoom: blackWidth, drawnWidth: blackWidth)
          .frame(width: target, height: height * 0.45)
          .offset(x: CGFloat(whitesBefore) * whiteWidth - target / 2)
      }
    }
    .frame(width: width, height: height)
  }

  @ViewBuilder
  private func key(
    _ midi: Int, isBlack: Bool, markRoom: CGFloat, drawnWidth: CGFloat? = nil
  ) -> some View {
    let mark = marks[midi]
    let shape = UnevenRoundedRectangle(
      bottomLeadingRadius: isBlack ? 8 : 12, bottomTrailingRadius: isBlack ? 8 : 12,
      style: .continuous)

    Button {
      focusedMidi = midi
      onPress?(midi)
    } label: {
      VStack {
        Spacer(minLength: 0)

        if let mark {
          NoteMark(kind: mark, label: nameOf(midi), maxSize: markRoom - 4)
        } else if midi % MusicNotes.octave == 0 {
          Text(nameOf(midi))
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(Color.black.opacity(0.55))
        }
      }
      .padding(.bottom, isBlack ? 6 : 8)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
    .buttonStyle(PianoKeyStyle(isBlack: isBlack, shape: shape, drawnWidth: drawnWidth))
    .overlay {
      if isFocused, focusedMidi ?? from == midi {
        shape.inset(by: 2).strokeBorder(.tint, lineWidth: 3)
      }
    }
    .disabled(onPress == nil)
    .accessibilityLabel(spokenNameOf(midi))
    .accessibilityAddTraits(isPressed(midi) ? .isSelected : [])
  }

  private func handleKey(_ key: KeyEquivalent) -> KeyPress.Result {
    let current = focusedMidi ?? from

    switch key {
    case .leftArrow:
      focusedMidi = max(from, current - 1)
    case .rightArrow:
      focusedMidi = min(to, current + 1)
    default:
      focusedMidi = current
      onPress?(current)
    }

    return .handled
  }
}

private struct PianoKeyStyle: ButtonStyle {
  @Environment(\.isEnabled) private var isEnabled

  let isBlack: Bool
  let shape: UnevenRoundedRectangle
  let drawnWidth: CGFloat?

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .background {
        shape.fill(isBlack ? Color.pianoBlackKey : Color.pianoWhiteKey)
          .overlay {
            if configuration.isPressed {
              shape.fill(isBlack ? Color.white.opacity(0.25) : Color.black.opacity(0.08))
            }
          }
      }
      .overlay {
        shape.strokeBorder(Color.black.opacity(isBlack ? 0 : 0.22), lineWidth: 1)
      }
      .frame(width: drawnWidth)
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
  }
}

/// Drawn the way tab reads it, high E on top. VoiceOver reads each string as one adjustable element.
struct GuitarFretboard: View {
  @ScaledMetric(relativeTo: .body) private var rowHeight = 44
  @ScaledMetric(relativeTo: .caption) private var nameWidth = 20

  let firstFret: Int
  let voicing: GuitarVoicing
  var markOf: (Int) -> NoteMarkKind = { _ in .new }
  /// Names a pitch the way the board writes it, for its mark and for VoiceOver.
  let spell: (Int) -> String
  /// Picking a fret (or nil to mute) for a string; without it the fretboard only shows.
  var onChange: ((Int, Int?) -> Void)?
  /// A checked neck keeps its pickers' room, as played, but takes no more picks.
  var isLocked = false
  var isMelody = false

  /// How tab and chord charts mark a string that isn't played.
  private static let mutedMark = "×"

  private var frets: [Int] { Array(firstFret..<(firstFret + Guitar.fretboardSpan)) }

  /// Muted and open each get a column when picking, one shared column when only showing.
  private var leadingWidth: CGFloat { onChange == nil ? 32 : (isMelody ? 44 : 88) }

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Guitar.tuning.indices.reversed(), id: \.self) { string in
        HStack(spacing: 0) {
          Text(MusicLabels.stringNames[string])
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(.mutedForeground)
            .frame(width: nameWidth)
            .accessibilityHidden(true)

          if let onChange {
            picker(string: string, onChange: onChange)
          } else {
            HStack(spacing: 0) {
              openOrMuted(voicing[string])
                .frame(width: leadingWidth)

              ForEach(frets, id: \.self) { fret in
                fretCell(string: string, fret: fret, height: rowHeight * 0.75)
              }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(MusicLabels.string(string))
            .accessibilityValue(position(string: string, fret: voicing[string]))
          }
        }
        // Every cell takes the row's height, so frets and the nut run unbroken down the neck.
        .fixedSize(horizontal: false, vertical: true)
      }

      HStack(spacing: 0) {
        Color.clear.frame(width: nameWidth + leadingWidth, height: 1)

        ForEach(frets, id: \.self) { fret in
          Text(fret, format: .number)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
            .frame(minWidth: 44, maxWidth: .infinity)
        }
      }
      .padding(.top, 4)
      .accessibilityHidden(true)

      FlowLayout(spacing: 16, rowSpacing: 4) {
        meaning(of: 0) {
          Text("Play without pressing a fret", tableName: "ActivitiesMusic")
        }
        if !isMelody {
          meaning(of: nil) { Text("Don’t play this string", tableName: "ActivitiesMusic") }
        }
      }
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.top, 8)
      // Each string says how it's played.
      .accessibilityHidden(true)
    }
  }

  private func meaning(of fret: Int?, @ViewBuilder words: () -> Text) -> some View {
    HStack(spacing: 6) {
      openOrMuted(fret).frame(width: 14, height: 14)
      words()
    }
  }

  private func position(string: Int, fret: Int?) -> String {
    MusicLabels.position(
      fret: fret, note: fret.map { spell(Guitar.noteMidi(string: string, fret: $0)) })
  }

  private func openOrMuted(_ fret: Int?) -> some View {
    ZStack {
      Color.clear

      if fret == nil {
        Text(Self.mutedMark)
          .typeStyle(.note.weight(.semibold))
          .foregroundStyle(.mutedForeground)
      } else if fret == 0 {
        Circle().strokeBorder(.primary, lineWidth: 2).frame(width: 14, height: 14)
      }
    }
  }

  @ViewBuilder
  private func picker(string: Int, onChange: @escaping (Int, Int?) -> Void) -> some View {
    if isMelody {
      ForEach([0] + frets, id: \.self) { fret in
        Button {
          onChange(string, fret)
        } label: {
          if fret == 0 {
            Circle().strokeBorder(voicing[string] == 0 ? Color.primary : .secondary, lineWidth: 2)
              .frame(width: 14, height: 14)
              .frame(width: 44, height: rowHeight)
              .contentShape(.rect)
          } else {
            fretCell(string: string, fret: fret, height: rowHeight)
              .contentShape(.rect)
          }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(MusicLabels.string(string))
        .accessibilityValue(position(string: string, fret: fret))
        .disabled(isLocked)
      }
    } else {
      chordPicker(string: string, onChange: onChange)
    }
  }

  private func chordPicker(string: Int, onChange: @escaping (Int, Int?) -> Void) -> some View {
    let current = voicing[string]
    let options: [Int?] = [nil, 0] + frets.map { Optional($0) }

    return HStack(spacing: 0) {
      Button {
        onChange(string, nil)
      } label: {
        Text(Self.mutedMark)
          .typeStyle(.body.weight(.semibold))
          .foregroundStyle(
            current == nil
              ? AnyShapeStyle(.primary) : AnyShapeStyle(Color(.foreground).opacity(0.2))
          )
          .frame(width: 44, height: rowHeight)
          .contentShape(.rect)
      }

      Button {
        onChange(string, 0)
      } label: {
        Circle()
          .strokeBorder(
            current == 0 ? AnyShapeStyle(.primary) : AnyShapeStyle(Color(.foreground).opacity(0.2)),
            lineWidth: 2
          )
          .background(Circle().fill(current == 0 ? Color.primary.opacity(0.1) : .clear))
          .frame(width: 14, height: 14)
          .frame(width: 44, height: rowHeight)
          .contentShape(.rect)
      }
      .overlay(alignment: .trailing) {
        Rectangle()
          .fill(firstFret == 1 ? AnyShapeStyle(.primary.opacity(0.7)) : AnyShapeStyle(.border))
          .frame(width: firstFret == 1 ? 4 : 2)
      }

      ForEach(frets, id: \.self) { fret in
        Button {
          onChange(string, fret)
        } label: {
          fretCell(string: string, fret: fret, height: rowHeight)
            .contentShape(.rect)
        }
      }
    }
    .buttonStyle(.plain)
    .disabled(isLocked)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(MusicLabels.string(string))
    .accessibilityValue(position(string: string, fret: current))
    .accessibilityAdjustableAction { direction in
      guard !isLocked else {
        return
      }

      let index = options.firstIndex(of: current) ?? 0
      let next = direction == .increment ? min(index + 1, options.count - 1) : max(index - 1, 0)

      if next != index {
        onChange(string, options[next])
      }
    }
  }

  private func fretCell(string: Int, fret: Int, height: CGFloat) -> some View {
    ZStack {
      Rectangle()
        .fill(.mutedForeground.opacity(0.5))
        .frame(height: 1)

      // Every string holds a mark's room, so a row is as tall with a note on it as without, at
      // every text size.
      if voicing[string] == fret, fret > 0 {
        NoteMark(
          kind: markOf(string),
          label: MusicLabels.display(spell(Guitar.noteMidi(string: string, fret: fret))))
      } else {
        NoteMark(kind: .new, label: "").hidden()
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    .frame(minWidth: 44, maxWidth: .infinity, minHeight: height, maxHeight: .infinity)
    .overlay(alignment: .trailing) {
      Rectangle().fill(.border).frame(width: 2)
    }
    .overlay(alignment: .leading) {
      if onChange == nil, fret == firstFret, firstFret == 1 {
        Rectangle().fill(.primary.opacity(0.7)).frame(width: 4)
      }
    }
  }
}
