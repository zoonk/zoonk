import SwiftUI

/// The picture's part of a card.
let coverArtWidth: CGFloat = 208
private let coverPadding: CGFloat = 32
/// The most a card's words take.
private let coverWordsWidth: CGFloat = 512

/// A cover's own mark, over and over, as wrapping paper: faint, and only in the room a wide card has
/// left between its words and its picture.
struct CoverPaper<Mark: View>: View {
  let size: CGFloat
  @ViewBuilder let mark: Mark

  private static var step: CGFloat { 75 }
  private static var tilt: Angle { .degrees(-12) }
  private static var fade: CGFloat { 80 }

  var body: some View {
    Canvas { context, area in
      // A narrower card has room for a copy or two, which look like smudges.
      guard area.width >= 960, let mark = context.resolveSymbol(id: 0) else { return }
      let down = -sin(Self.tilt.radians)
      context.rotate(by: Self.tilt)

      // Tilted, the rows start before the card's corner and run past the opposite one.
      let columns = Int(-area.height * down / Self.step) - 1...Int(area.width / Self.step) + 1
      let rows = -1...Int((area.width * down + area.height) / Self.step) + 1
      for row in rows {
        for column in columns where (row + column).isMultiple(of: 2) {
          context.draw(
            mark,
            at: CGPoint(
              x: (CGFloat(column) + 0.5) * Self.step, y: (CGFloat(row) + 0.5) * Self.step))
        }
      }
    } symbols: {
      mark.frame(width: size, height: size).tag(0)
    }
    .opacity(0.18)
    .mask {
      HStack(spacing: 0) {
        Color.clear.frame(width: coverPadding + coverWordsWidth)
        LinearGradient(colors: [.clear, .black], startPoint: .leading, endPoint: .trailing)
          .frame(width: Self.fade)
        Color.black
        LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
          .frame(width: Self.fade)
        Color.clear.frame(width: coverArtWidth)
      }
    }
    .accessibilityHidden(true)
  }
}

extension EnvironmentValues {
  /// A cover is one card where its shelf has room.
  @Entry var isCoverCard = false
}

/// What's next with what goes with it. On a phone those are rows under the cover; where there's room
/// each is a card, beside the cover when they all fit there and in a row under it when they don't.
struct CoverShelf<Cover: View, Cards: View, Rows: View>: View {
  /// Past this many under a cover, a row of cards starts another.
  var mostAcross = Int.max
  @ViewBuilder let cover: () -> Cover
  @ViewBuilder let cards: () -> Cards
  @ViewBuilder let rows: () -> Rows

  @Environment(\.stacksContent) private var stacks
  private var hasCover: Bool { Cover.self != EmptyView.self }

  var body: some View {
    ViewThatFits(in: .horizontal) {
      if !stacks {
        ShelfLayout(hasCover: hasCover, mostAcross: mostAcross) {
          if hasCover {
            VStack(spacing: 0) { cover() }.environment(\.isCoverCard, true)
          }
          cards()
        }
        // A row pads what follows it by itself; a card doesn't.
        .padding(.bottom, 12)
        .frame(minWidth: 512, idealWidth: 512, maxWidth: .infinity)
      }

      VStack(spacing: 16) {
        cover()
        rows()
      }
    }
  }
}

extension CoverShelf where Cards == EmptyView, Rows == EmptyView {
  init(@ViewBuilder cover: @escaping () -> Cover) {
    self.init(cover: cover, cards: { EmptyView() }, rows: { EmptyView() })
  }
}

/// The cover first, then its cards. Past the least each needs, the cover grows as two of them do.
private struct ShelfLayout: Layout {
  private typealias Row = (items: [(view: LayoutSubview, width: CGFloat)], height: CGFloat)

  let hasCover: Bool
  let mostAcross: Int

  private static let gap: CGFloat = 16
  private static let cover: CGFloat = 480
  private static let beside: CGFloat = 168
  /// Four still make one row on the narrowest shelf.
  private static let under: CGFloat = 116

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? 0
    let rows = rows(in: width, subviews)
    let gaps = Self.gap * CGFloat(max(0, rows.count - 1))
    return CGSize(width: width, height: rows.reduce(gaps) { $0 + $1.height })
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    var y = bounds.minY
    for row in rows(in: bounds.width, subviews) {
      var x = bounds.minX
      for item in row.items {
        item.view.place(
          at: CGPoint(x: x, y: y),
          proposal: ProposedViewSize(width: item.width, height: row.height))
        x += item.width + Self.gap
      }
      y += row.height + Self.gap
    }
  }

  private func rows(in width: CGFloat, _ subviews: Subviews) -> [Row] {
    let cards = Array(subviews.dropFirst(hasCover ? 1 : 0))
    let count = CGFloat(cards.count)
    guard hasCover, let cover = subviews.first else { return grid(cards, in: width) }

    let spare = width - Self.cover - count * (Self.beside + Self.gap)
    guard !cards.isEmpty, spare >= 0 else {
      return [row([(cover, width)])] + grid(cards, in: width)
    }

    let share = spare / (count + 2)
    return [row([(cover, Self.cover + share * 2)] + cards.map { ($0, Self.beside + share) })]
  }

  private func grid(_ cards: [LayoutSubview], in width: CGFloat) -> [Row] {
    guard !cards.isEmpty else { return [] }
    let fit = Int((width + Self.gap) / (Self.under + Self.gap))
    let columns = max(1, min(cards.count, fit, mostAcross))
    let part = (width - Self.gap * CGFloat(columns - 1)) / CGFloat(columns)
    return stride(from: 0, to: cards.count, by: columns).map { start in
      row(cards[start..<min(start + columns, cards.count)].map { ($0, part) })
    }
  }

  private func row(_ items: [(view: LayoutSubview, width: CGFloat)]) -> Row {
    let heights = items.map {
      $0.view.sizeThatFits(ProposedViewSize(width: $0.width, height: nil)).height
    }
    return (items, heights.max() ?? 0)
  }
}

/// One thing to do: its picture, its name, a line about it and its one action. On a phone the picture
/// runs to both edges of the screen with the words under it, and where there's room it's one card,
/// the picture at its end.
struct Cover<Face: View, Tag: View, Chip: View, Fields: View, Actions: View, Note: View>: View {
  let title: String
  let line: String
  /// Before the line, such as a school's crest.
  var lineMark: AnyView?
  /// What the line names has more behind it.
  var openLine: (() -> Void)?
  /// What a press on the line does: opens what it names, or picks another.
  var lineSymbol = "chevron.forward"
  /// A phone keeps two lines for it, so the action under it holds its place from one cover to the next.
  var keepsLineRoom = true
  /// Why the last press didn't go through, under the buttons it was made on.
  var failure: LocalizedStringResource?
  /// The ground and the picture, `side` at most, in the last `width` of a card or the middle of a
  /// phone's band.
  @ViewBuilder let face: (_ side: CGFloat, _ width: CGFloat?) -> Face
  /// On the picture's corner, where it takes no line from what's under it.
  @ViewBuilder let tag: Tag
  /// Beside the line on a phone, and after the buttons on a card.
  @ViewBuilder let chip: Chip
  /// Already filled in, between the line and the buttons.
  @ViewBuilder let fields: Fields
  @ViewBuilder let actions: Actions
  /// Small, under the buttons.
  @ViewBuilder let note: Note

  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.isCoverCard) private var isCard
  @Environment(\.listRowGutter) private var gutter
  @Environment(\.dynamicTypeSize) private var size

  var body: some View {
    if isCard {
      // The words stand on the card's lower edge, so the action keeps its place whatever the name's length.
      words(wide: true)
        .padding(
          EdgeInsets(
            top: coverPadding, leading: coverPadding, bottom: coverPadding, trailing: coverArtWidth)
        )
        .frame(maxWidth: .infinity, minHeight: 224, maxHeight: .infinity, alignment: .bottomLeading)
        .background { face(160, coverArtWidth) }
        .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
        .overlay(alignment: .topTrailing) { tag.padding(12) }
    } else {
      VStack(spacing: 16) {
        face(min(112, height * 0.82), nil)
          .frame(height: height)
          .padding(.horizontal, -gutter)
          .overlay(alignment: .topTrailing) { tag.padding(.vertical, 12) }
        words(wide: false)
      }
    }
  }

  private var height: CGFloat {
    if size.isAccessibilitySize { return 64 }
    return windowHeight > 0 ? min(152, max(104, windowHeight * 0.18)) : 152
  }

  private func words(wide: Bool) -> some View {
    let style: TypeStyle = wide ? .coverTitle : .stepHeading
    // At the largest sizes the line goes under the buttons, so the main one stays on the first screen.
    let buttonsFirst = size.isAccessibilitySize
    let chipsBeside = !wide && !buttonsFirst
    return VStack(alignment: .leading, spacing: wide ? 8 : 4) {
      Text(verbatim: title)
        .typeStyle(style)
        .wholeWords(title, in: style, balanced: true)
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .accessibilityAddTraits(.isHeader)
        .layoutBlock(.heading, text: Text(verbatim: title))

      if chipsBeside, Chip.self != EmptyView.self {
        HStack(spacing: 12) {
          if !line.isEmpty {
            shownLine(wide: wide).frame(maxWidth: .infinity, alignment: .leading)
          }
          chip
        }
      } else if !buttonsFirst, !line.isEmpty {
        shownLine(wide: wide)
      }

      if Fields.self != EmptyView.self {
        FlowLayout(spacing: 8) { fields }.padding(.top, 12)
      }

      if Actions.self != EmptyView.self || (wide && Chip.self != EmptyView.self) {
        HStack(spacing: 12) {
          if Actions.self != EmptyView.self {
            SharedButtonRow(spacing: 10, leastWidth: wide ? 192 : nil) { actions }
              .controlSize(.large)
              .minimumScaleFactor(0.8)
          }
          if wide { chip }
        }
        .padding(.top, wide ? 12 : 10)
      }

      if let failure {
        FailureLine(message: failure).typeStyle(.note).padding(.top, 4)
      }
      if Note.self != EmptyView.self {
        note
          .frame(maxWidth: .infinity, alignment: wide ? .leading : .center)
          .padding(.top, 8)
      }
      if buttonsFirst, !line.isEmpty { shownLine(wide: wide).padding(.top, 12) }
      if buttonsFirst, !wide, Chip.self != EmptyView.self { chip.padding(.top, 12) }
    }
    .frame(maxWidth: wide ? coverWordsWidth : .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
  }

  @ViewBuilder private func shownLine(wide: Bool) -> some View {
    if let openLine {
      Button(action: openLine) {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          lineText(wide: wide)
          Image(systemName: lineSymbol)
            .typeStyle(.meta.weight(.semibold))
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
    } else if let lineMark {
      HStack(spacing: 8) {
        lineMark
        lineText(wide: wide)
      }
    } else {
      lineText(wide: wide)
    }
  }

  private func lineText(wide: Bool) -> some View {
    Text(verbatim: line)
      .typeStyle(wide ? .snugReading : .smallPassage)
      .foregroundStyle(.mutedForeground)
      .lineLimit((wide || !keepsLineRoom ? 1 : 2)...(size > .large ? 12 : wide ? 3 : 2))
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// One thing by its picture with its name under it, on a card.
struct PictureCard<Picture: View, Corner: View, Foot: View>: View {
  let name: String
  /// Done, so its name is quiet.
  var isQuiet = false
  /// Shorter, two in a row on a phone.
  var isSmall = false
  var ground = Color.muted.opacity(0.7)
  /// Drawn in `side` by `side`.
  @ViewBuilder let picture: (_ side: CGFloat) -> Picture
  @ViewBuilder let corner: Corner
  /// One small thing under the name.
  @ViewBuilder let foot: Foot

  var body: some View {
    VStack(spacing: isSmall ? 24 : 18) {
      picture(isSmall ? 70 : 96)
      VStack(spacing: 6) {
        // What its picture already says isn't written again.
        if !name.isEmpty { words }
        foot
      }
    }
    .padding(
      EdgeInsets(
        top: isSmall ? 20 : 32, leading: isSmall ? 8 : 12, bottom: isSmall ? 18 : 24,
        trailing: isSmall ? 8 : 12)
    )
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .overlay(alignment: .topTrailing) { corner.padding(14) }
    .background(ground, in: .rect(cornerRadius: Radius.xl, style: .continuous))
    .contentShape(.rect(cornerRadius: Radius.xl, style: .continuous))
  }

  private var words: some View {
    let style: TypeStyle = isQuiet ? .body : .rowTitle
    return Text(verbatim: name)
      .typeStyle(style)
      .wholeWords(
        name, in: style, alignment: .center, balanced: true, least: isSmall ? .xSmall : .large
      )
      .foregroundStyle(isQuiet ? .mutedForeground : Color(.foreground))
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
  }
}

struct LessonPlaceholder: View {
  let side: CGFloat
  var tint: Color = .mutedForeground

  var body: some View {
    Image(systemName: LearnKind.lesson.systemImage)
      .resizable().scaledToFit().frame(width: side / 2, height: side / 2)
      .foregroundStyle(tint).accessibilityHidden(true)
  }
}

struct LessonArt: View {
  let url: String
  let inColor: Bool
  let side: CGFloat

  var body: some View {
    LoadedLessonPicture(url: url) { picture, _ in
      if let picture {
        picture.image(inColor: inColor)
      } else {
        LessonPlaceholder(side: side)
      }
    }
    .frame(width: side, height: side)
  }
}

/// Hands on a lesson's picture, and none until it's there. `isMissing` once it didn't come.
struct LoadedLessonPicture<Content: View>: View {
  let url: String
  @ViewBuilder let content: (_ picture: LessonPicture?, _ isMissing: Bool) -> Content
  @Environment(\.imageLoader) private var loader
  @State private var loaded: (url: String, picture: LessonPicture)?
  @State private var missing: String?

  var body: some View {
    // A stack is there to load for even while its content draws nothing.
    ZStack {
      content(
        loaded?.url == url
          ? loaded?.picture : loader?.lessonPictures.object(forKey: url as NSString),
        missing == url)
    }
    .task(id: url) {
      guard let loader else { return }
      await loader.loadLessonPicture(url)
      guard !Task.isCancelled else { return }
      if let picture = loader.lessonPictures.object(forKey: url as NSString) {
        loaded = (url, picture)
      } else {
        missing = url
      }
    }
  }
}
