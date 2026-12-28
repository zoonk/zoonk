import SwiftUI

/// How the endings are laid out, and the room each one's picture gets.
struct EndingSize {
  enum Kind {
    case beside
    /// A picture as wide as the row, with its name over it.
    case long
    /// The pictures don't tell the endings apart, so there are only names.
    case words
  }

  let kind: Kind
  let isWide: Bool
  let isLow: Bool
  /// About what a picture gets, which says which of its words are big enough to read.
  let room: CGSize
  let leastPicture: CGFloat
  /// Room for a mark beside the name.
  let nameHeight: CGFloat
  /// Past it the rows would only grow emptier.
  let mostHeight: CGFloat?

  init(parts: [DrawingArea?], isLow: Bool, isWide: Bool) {
    self.isLow = isLow
    self.isWide = isWide
    let drawn = parts.compactMap(\.self)
    let standsUnderName = isWide && drawn.count == parts.count && !drawn.areLong
    nameHeight = standsUnderName ? 40 : isLow ? 28 : 32

    if drawn.count < parts.count {
      (kind, room, leastPicture, mostHeight) = (.words, .zero, 0, nil)
    } else if drawn.areLong {
      kind = .long
      room = CGSize(width: 337, height: 84)
      leastPicture = isWide ? 72 : isLow ? 36 : 44
      mostHeight = 420
    } else {
      kind = .beside
      switch parts.count {
      case ..<3:
        room = CGSize(width: 190, height: 128)
        leastPicture = isWide ? 160 : 88
        mostHeight = 320
      case 3:
        room = CGSize(width: 190, height: 104)
        leastPicture = isWide ? 112 : isLow ? 60 : 72
        mostHeight = 464
      default:
        room = CGSize(width: 160, height: 74)
        leastPicture = isWide ? 112 : isLow ? 44 : 52
        mostHeight = 512
      }
    }
  }
}

/// On a phone the rows share the height that's left. On a wide page they stand side by side, except
/// for long pictures and names alone.
struct EndingsLayout<Row: View>: View {
  let size: EndingSize
  let isStacked: Bool
  let count: Int
  @ViewBuilder let row: (Int) -> Row

  private var spacing: CGFloat { size.isLow ? 6 : 8 }
  private var columns: Int { size.isWide && size.kind == .beside ? (count == 3 ? 3 : 2) : 1 }
  private var sharesHeight: Bool { !size.isWide && !isStacked && size.kind != .words }

  var body: some View {
    let lines = stride(from: 0, to: count, by: columns).map {
      Array($0..<min($0 + columns, count))
    }

    VStack(spacing: spacing) {
      ForEach(lines, id: \.self) { line in
        HStack(spacing: spacing) {
          ForEach(line, id: \.self, content: row)
        }
      }
    }
    .frame(maxHeight: sharesHeight ? size.mostHeight : nil, alignment: .top)
    .fixedSize(horizontal: false, vertical: !sharesHeight)
  }
}

/// One of the lesson's endings. Its name stays at the row's top start in every state.
struct EndingRow: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @Environment(\.stacksContent) private var isStacked

  let label: String
  let landed: [DrawnPlacing.Situation]
  /// Where the one that just landed was asked about.
  let travelsFrom: CGRect?
  let icons: [String: LessonIcon]
  let tone: AnswerTone
  let why: String?
  let size: EndingSize
  /// Nil when the pictures don't tell the endings apart.
  let picture: SmallDrawing?

  private static let nameStyle = TypeStyle.snugReading.weight(.semibold)

  var body: some View {
    content
      .padding(.vertical, size.isLow ? 8 : 12)
      .padding(.horizontal, size.kind == .words ? 16 : 12)
      .frame(
        maxWidth: .infinity, minHeight: size.kind == .words ? 52 : nil,
        maxHeight: size.kind == .words ? nil : .infinity,
        alignment: size.kind == .words ? .leading : .topLeading
      )
      .answerSurface(tone)
      .background(Color(.background), in: .rect(cornerRadius: Radius.xl, style: .continuous))
      .animation(reduceMotion ? nil : .easeOut(duration: 0.15), value: tone)
  }

  @ViewBuilder
  private var content: some View {
    if let why {
      VStack(alignment: .leading, spacing: 2) {
        nameLine {
          marks
          Spacer(minLength: 0)
          Image(systemName: "xmark")
            .typeStyle(.body.weight(.semibold).symbol())
            .foregroundStyle(.destructiveText)
        }
        FeedbackLine.notQuite(why)
          .typeStyle(.body)
          .foregroundStyle(Color(.foreground))
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
      }
    } else if let picture, size.kind == .long {
      long(picture)
    } else if let picture, size.isWide {
      VStack(alignment: .leading, spacing: 8) {
        nameLine { marks }
        shown(picture)
          .frame(minHeight: size.leastPicture, idealHeight: size.leastPicture)
      }
    } else if let picture {
      BesidePicture(
        leastPicture: size.leastPicture, isStacked: isStacked,
        widestWord: Self.nameStyle.widestWordWidth(
          LessonRichText.spoken(label), at: dynamicTypeSize, legibility: legibility)
      ) {
        VStack(alignment: .leading, spacing: 0) {
          nameLine { EmptyView() }
          Spacer(minLength: 0)
          marks
        }
        shown(picture)
      }
    } else {
      nameLine { marks }
    }
  }

  private func long(_ picture: SmallDrawing) -> some View {
    let layout =
      size.isWide
      ? AnyLayout(HStackLayout(spacing: 16))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: 4))

    return layout {
      nameLine { marks }
        .frame(maxWidth: .infinity, alignment: .leading)
      shown(picture)
        .frame(
          minHeight: size.leastPicture,
          idealHeight: isStacked ? size.room.height : size.leastPicture
        )
        .frame(maxWidth: size.isWide ? 320 : .infinity)
    }
  }

  private func shown(_ picture: SmallDrawing) -> some View {
    picture
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .opacity(tone == .wrong ? 0.4 : 1)
  }

  private func nameLine(@ViewBuilder _ after: () -> some View) -> some View {
    HStack(spacing: 8) {
      LessonRichText(label)
        .typeStyle(Self.nameStyle)
        .foregroundStyle(Color(.foreground))
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
      after()
    }
    .frame(minHeight: size.nameHeight)
  }

  @ViewBuilder
  private var marks: some View {
    if !landed.isEmpty {
      HStack(spacing: -8) {
        ForEach(landed) { one in
          LandedMark(
            icon: icons[one.icon], from: one.id == landed.last?.id ? travelsFrom : nil,
            size: size.isLow ? 28 : 32
          )
          .transition(.identity)
        }
      }
      .transition(.identity)
    }
  }
}

/// The picture at the row's end, never wider than a share of it, so it stays the same beside every
/// name. It goes under a name with a word too long for the room beside it.
private struct BesidePicture: Layout {
  let leastPicture: CGFloat
  let isStacked: Bool
  let widestWord: CGFloat

  private static let gap: CGFloat = 12
  private static let stackedGap: CGFloat = 8

  private struct Frames {
    let name: CGRect
    let picture: CGRect
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? 320
    let height = frames(width: width, height: nil, subviews).picture.maxY
    return CGSize(width: width, height: max(height, proposal.height ?? height))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let frames = frames(width: bounds.width, height: bounds.height, subviews)

    for (subview, frame) in zip(subviews, [frames.name, frames.picture]) {
      subview.place(
        at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
        proposal: ProposedViewSize(frame.size))
    }
  }

  private func frames(width: CGFloat, height: CGFloat?, _ subviews: Subviews) -> Frames {
    let picture = min(190, width * 0.58)
    let room = width - picture - Self.gap
    let goesUnder = isStacked || widestWord > room
    let nameWidth = goesUnder ? width : room
    let name = subviews[0].sizeThatFits(ProposedViewSize(width: nameWidth, height: nil)).height

    if goesUnder {
      let top = name + Self.stackedGap
      return Frames(
        name: CGRect(x: 0, y: 0, width: width, height: name),
        picture: CGRect(
          x: 0, y: top, width: width, height: max(leastPicture, (height ?? 0) - top)))
    }

    let whole = max(name, leastPicture, height ?? 0)
    return Frames(
      name: CGRect(x: 0, y: 0, width: nameWidth, height: whole),
      picture: CGRect(x: width - picture, y: 0, width: picture, height: whole))
  }
}

/// Travels from where it was asked about to the ending it belongs to, once, as it comes in.
private struct LandedMark: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var hasArrived = false

  let icon: LessonIcon?
  let from: CGRect?
  let size: CGFloat

  /// The one it was asked about with, already loaded, so it never leaves blank.
  private static let iconSize: CGFloat = 56

  var body: some View {
    let start = hasArrived || reduceMotion ? nil : from

    DrawnIcon(icon: icon, size: Self.iconSize)
      .scaleEffect(size * 0.69 / Self.iconSize)
      .frame(width: size, height: size)
      .background(Color(.background), in: .circle)
      .overlay(Circle().strokeBorder(.success, lineWidth: 1.5))
      .visualEffect { content, proxy in
        let own = proxy.frame(in: .global)

        return
          content
          .scaleEffect(start.map { $0.width / own.width } ?? 1)
          .offset(
            x: start.map { $0.midX - own.midX } ?? 0, y: start.map { $0.midY - own.midY } ?? 0)
      }
      .onAppear {
        withAnimation(.timingCurve(0.22, 1, 0.36, 1, duration: .settle)) { hasArrived = true }
      }
  }
}

/// One that can't be tapped anymore keeps its colors: it's the lesson's ending, still to be read.
struct EndingStyle: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.99 : 1)
      .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
  }
}
