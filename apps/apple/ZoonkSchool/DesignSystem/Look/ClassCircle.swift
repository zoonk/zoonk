import SwiftUI

/// Who: a class by its short name, or one of its subjects by its picture.
struct ClassCircle: View {
  /// `now` is the class that's on, `done` is over with its attendance taken, `accounted` is a class
  /// where nobody is unexplained and `untaken` owes its attendance. Among others, `picked` are those
  /// chosen and `chosen` the one a page is about.
  enum State {
    case accounted, chosen, done, now, picked, plain, untaken
  }

  let name: String
  var state = State.plain
  /// How many children nobody explained, in amber.
  var needed = 0
  /// In place of its name, such as a subject's picture.
  var picture: Art?
  /// For whoever works at more than one school.
  var crest: SchoolCrest?
  /// The whole name is written beside it, so VoiceOver hears only its marks here.
  var isNamed = false
  /// On a card's own gray, where a plain one is the page's color.
  var isOnCard = false
  var size: CGFloat = 52

  var body: some View {
    face
      .frame(width: size, height: size)
      .overlay(alignment: .bottomTrailing) {
        if state == .done { CheckBadge(size: max(16, size * 0.34)) }
      }
      .overlay(alignment: .bottomLeading) {
        if let crest {
          crest.sized(max(16, size * 0.36))
            .background {
              RoundedRectangle(cornerRadius: Radius.sm).fill(Color(.background)).padding(-2)
            }
            .offset(x: -size * 0.06, y: size * 0.06)
        }
      }
      .overlay(alignment: .topTrailing) {
        if needed > 0 {
          CountMark(count: needed, tone: .needed)
            .background { Capsule().fill(Color(.background)).padding(-2) }
            .offset(x: 4, y: -4)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: words))
      .accessibilityHidden(words.isEmpty)
  }

  func sized(_ size: CGFloat) -> ClassCircle {
    var circle = self
    circle.size = size
    return circle
  }

  @ViewBuilder private var face: some View {
    let ink = state == .picked ? Color(.background) : Color(.foreground)

    ZStack {
      ground
      if let picture {
        ArtView(art: picture, side: size * 0.58)
      } else {
        let mark = classMark(name)
        Text(verbatim: mark)
          .typeStyle(
            TypeStyle(
              size: size * (mark.count <= 2 ? 0.34 : mark.count == 3 ? 0.29 : 0.23),
              relativeTo: .body, weight: .semibold, tracking: -0.025)
          )
          // Read from a meter away: the circle is its size, whatever the text's.
          .dynamicTypeSize(.large)
          .lineLimit(1)
          .foregroundStyle(ink)
      }
    }
  }

  @ViewBuilder private var ground: some View {
    switch state {
    case .plain: Circle().fill(isOnCard ? Color(.background) : .muted)
    case .accounted, .done:
      Circle().fill(Color(.background)).overlay { Circle().fill(Color.success.opacity(0.15)) }
    case .picked: Circle().fill(Color(.foreground))
    case .chosen:
      Circle().fill(Color(.background))
        .overlay { Circle().strokeBorder(Color(.foreground), lineWidth: 2) }
    case .now:
      Circle().fill(Color(.background))
        .overlay { Circle().strokeBorder(.success, lineWidth: max(2, size * 0.05)) }
        .background { Circle().fill(Color.success.opacity(0.2)).padding(-6) }
    case .untaken:
      let line = max(1.5, size * 0.03)
      Circle().fill(Color(.background))
        .overlay {
          Circle().inset(by: line / 2)
            .stroke(.mutedForeground, style: StrokeStyle(lineWidth: line, dash: [line * 2.6]))
        }
    }
  }

  /// What its marks say, which no one reads in them.
  /// Its name and its marks, for VoiceOver.
  var words: String {
    let mark: String? =
      switch state {
      case .accounted:
        String(
          localized: "everyone accounted for", table: "Look",
          comment:
            "Said by a screen reader after a class's name: attendance was taken, and nobody is away without a reason."
        )
      case .done:
        String(
          localized: "attendance taken", table: "Look",
          comment: "Said by a screen reader after a class's name.")
      case .now:
        String(
          localized: "now", table: "Look",
          comment: "Said by a screen reader after a class's name: the class is on.")
      case .untaken:
        String(
          localized: "attendance not taken", table: "Look",
          comment: "Said by a screen reader after a class's name.")
      case .chosen, .picked, .plain: nil
      }
    let away =
      needed > 0
      ? String(
        localized: "\(needed) children away with no reason", table: "Look",
        comment:
          "Said by a screen reader after a class's name: children who are away and whom nobody explained."
      ) : nil

    return [isNamed ? nil : name, mark, away, crest?.name].compactMap(\.self)
      .joined(separator: ", ")
  }
}

/// How many: black waits for whoever is reading, amber is somebody who needs them. What they are is
/// said by what it's on.
struct CountMark: View {
  enum Tone {
    case needed, todo
  }

  let count: Int
  var tone = Tone.todo

  var body: some View {
    Text(count, format: .number)
      .typeStyle(.meta.weight(.semibold).monospacedDigit())
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
      .foregroundStyle(tone == .needed ? Color.black : Color(.background))
      .padding(.horizontal, 6)
      .frame(minWidth: 24, minHeight: 24)
      .background(tone == .needed ? .warning : Color(.foreground), in: .capsule)
      .accessibilityHidden(true)
  }
}
