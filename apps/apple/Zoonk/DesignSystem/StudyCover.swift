import SwiftUI

struct StudyCover {
  enum Art {
    case lesson(LessonPicture?, held: Bool = false)
    case icon(String, held: Bool = false)
    case activity(LearnKind)
    case finish

    private var hue: Color {
      switch self {
      case .lesson(_, true), .icon(_, true): Color(.foreground)
      case .lesson, .icon, .finish: .success
      case .activity(.challenge): Color(.trickster)
      case .activity(let kind): kind.color
      }
    }

    private var tint: Color {
      switch self {
      case .lesson(_, true), .icon(_, true): .muted
      case .lesson, .icon, .finish: hue.opacity(0.14)
      case .activity(.challenge): hue.opacity(0.13)
      case .activity: hue.opacity(0.15)
      }
    }

    @MainActor @ViewBuilder func mark(side: CGFloat) -> some View {
      switch self {
      case .icon(let url, let held):
        LessonArt(url: url, inColor: !held, side: side)
      case .lesson(nil, _):
        LessonPlaceholder(side: side)
      case .lesson(let picture?, let held):
        picture.image(inColor: !held)
          .frame(width: side, height: side)
      case .activity(.challenge):
        TricksterCharacter(faceOnly: true)
          .frame(width: side, height: side)
      default:
        Image(systemName: symbol)
          .resizable().scaledToFit()
          .frame(width: side / 2, height: side / 2)
          .foregroundStyle(hue)
          .accessibilityHidden(true)
      }
    }

    private var symbol: String {
      switch self {
      case .lesson, .icon: LearnKind.lesson.systemImage
      case .activity(let kind): kind.systemImage
      case .finish: "flag"
      }
    }

    /// A lesson's picture is a sticker, put down by hand on its cover.
    @MainActor @ViewBuilder fileprivate func onCover(side: CGFloat) -> some View {
      switch self {
      case .icon, .lesson(.some, _): mark(side: side).rotationEffect(.degrees(6))
      case .lesson(nil, false): LessonPlaceholder(side: side, tint: .success)
      default: mark(side: side)
      }
    }

    /// What a card's paper repeats; what's held goes without, as it does without color.
    @MainActor @ViewBuilder private var paper: some View {
      switch self {
      case .icon(_, true), .lesson(_, true): EmptyView()
      case .icon(let url, _):
        LoadedLessonPicture(url: url) { picture in
          if let picture { Self.paper(picture) }
        }
      case .lesson(let picture?, _): Self.paper(picture)
      case .lesson(nil, _): CoverPaper(size: 46) { LessonPlaceholder(side: 92, tint: .success) }
      case .activity(.challenge): CoverPaper(size: 46) { TricksterCharacter(faceOnly: true) }
      default: CoverPaper(size: 46) { mark(side: 92) }
      }
    }

    @MainActor private static func paper(_ picture: LessonPicture) -> some View {
      CoverPaper(size: 60) { picture.image(inColor: false, ink: .success) }
    }

    @MainActor func tile(height: CGFloat) -> some View {
      tint
        .frame(height: height)
        .overlay { mark(side: min(128, height * 0.82)) }
        .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    }

    /// Behind a cover's words, or over them on a phone, with how far the lesson got along its edge.
    @MainActor fileprivate func face(
      side: CGFloat, width: CGFloat? = nil, progress: Double?
    ) -> some View {
      tint
        .overlay {
          if width != nil { paper }
        }
        .overlay(alignment: .trailing) {
          onCover(side: side).frame(maxWidth: width ?? .infinity)
        }
        .overlay(alignment: .bottom) {
          if let progress {
            Meter(value: progress, height: 4)
          }
        }
    }
  }

  let art: Art
  let title: String
  let line: String
}

/// The picture's part of a card.
private let coverArtWidth: CGFloat = 208
private let coverPadding: CGFloat = 32
/// The most a card's words take.
private let coverWordsWidth: CGFloat = 512

/// A cover's own mark, over and over, as wrapping paper: faint, and only in the room a wide card has
/// left between its words and its picture.
private struct CoverPaper<Mark: View>: View {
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
  @Entry fileprivate var isCoverCard = false
}

/// What's next with the rest of its stage. On a phone the lessons are rows under the cover; where
/// there's room each is a card, beside the cover when they all fit there and in a row under it when
/// they don't.
struct CoverShelf<Cover: View>: View {
  var lessons: [StageLessons.Lesson] = []
  var busy: String?
  var open: (StageLessons.Lesson) -> Void = { _ in }
  @ViewBuilder let cover: () -> Cover

  @Environment(\.stacksContent) private var stacks
  private var hasCover: Bool { Cover.self != EmptyView.self }

  var body: some View {
    ViewThatFits(in: .horizontal) {
      if !stacks {
        ShelfLayout(hasCover: hasCover) {
          if hasCover {
            VStack(spacing: 0) { cover() }.environment(\.isCoverCard, true)
          }
          LessonCards(lessons: lessons, busy: busy, open: open)
        }
        // A row pads what follows it by itself; a card doesn't.
        .padding(.bottom, 12)
        .frame(minWidth: 512, idealWidth: 512, maxWidth: .infinity)
      }

      VStack(spacing: 16) {
        cover()
        if !lessons.isEmpty {
          StageLessons(lessons: lessons, busy: busy, open: open)
        }
      }
    }
  }
}

/// The cover first, then the lessons. Past the least each needs, the cover grows as two of them do.
private struct ShelfLayout: Layout {
  private typealias Row = (items: [(view: LayoutSubview, width: CGFloat)], height: CGFloat)

  let hasCover: Bool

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
    let columns = max(1, min(cards.count, fit))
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

struct NextCover<Actions: View>: View {
  let cover: StudyCover
  var progress: Double?
  /// "Asked a lot" on the picture's corner, where it takes no line from what's under it.
  var askedOften = false
  /// Why the last press didn't go through, under the buttons it was made on.
  var failure: LocalizedStringResource?
  @ViewBuilder let actions: () -> Actions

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
        .background { cover.art.face(side: 160, width: coverArtWidth, progress: progress) }
        .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
        .overlay(alignment: .topTrailing) { tag.padding(12) }
    } else {
      VStack(spacing: 16) {
        cover.art.face(side: min(112, height * 0.82), progress: progress)
          .frame(height: height)
          .padding(.horizontal, -gutter)
          .overlay(alignment: .topTrailing) { tag.padding(.vertical, 12) }
        words(wide: false)
      }
    }
  }

  @ViewBuilder private var tag: some View {
    if askedOften {
      FrequencyChip()
        .background(
          Color(.background), in: .rect(cornerRadius: Radius.sm, style: .continuous)
        )
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    }
  }

  private var height: CGFloat {
    if size.isAccessibilitySize { return 64 }
    return windowHeight > 0 ? min(152, max(104, windowHeight * 0.18)) : 152
  }

  private func words(wide: Bool) -> some View {
    let title: TypeStyle = wide ? .coverTitle : .stepHeading
    // At the largest sizes the line goes under the buttons, so the main one stays on the first screen.
    let buttonsFirst = size.isAccessibilitySize
    return VStack(alignment: .leading, spacing: wide ? 8 : 4) {
      Text(verbatim: cover.title)
        .typeStyle(title)
        .wholeWords(cover.title, in: title, balanced: true)
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .accessibilityAddTraits(.isHeader)
        .layoutBlock(.heading, text: Text(verbatim: cover.title))
      if !buttonsFirst, !cover.line.isEmpty { line(wide: wide) }

      SharedButtonRow(spacing: 10, leastWidth: wide ? 192 : nil) { actions() }
        .controlSize(.large)
        .minimumScaleFactor(0.8)
        .padding(.top, wide ? 12 : 10)

      if let failure {
        FailureLine(message: failure).typeStyle(.note).padding(.top, 4)
      }
      if buttonsFirst, !cover.line.isEmpty { line(wide: wide).padding(.top, 12) }
    }
    .frame(maxWidth: wide ? coverWordsWidth : .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
  }

  private func line(wide: Bool) -> some View {
    Text(verbatim: cover.line)
      .typeStyle(wide ? .snugReading : .smallPassage)
      .foregroundStyle(.mutedForeground)
      .lineLimit((wide ? 1 : 2)...(size > .large ? 12 : wide ? 3 : 2))
      .fixedSize(horizontal: false, vertical: true)
  }
}

struct StageLessons: View {
  static let markSize = 32.0

  struct Lesson: Identifiable {
    let id: String
    let title: String
    let art: StudyCover.Art
    let done: Bool
    /// Done without being studied, since the learner already knew it.
    var known = false
    /// At the row's end, such as the stage a fight left to win follows.
    var detail: String?

    @MainActor func picture(side: CGFloat) -> some View {
      Group {
        if case .lesson(let picture?, _) = art {
          picture.image(inColor: done && !known)
        } else if case .icon(let url, _) = art {
          LessonArt(url: url, inColor: done && !known, side: side)
        } else {
          art.mark(side: side)
        }
      }
      .frame(width: side, height: side)
    }

    @MainActor @ViewBuilder var end: some View {
      if known {
        RowSymbol("forward.fill").foregroundStyle(.mutedForeground).accessibilityHidden(true)
      } else if done {
        RowSymbol("checkmark").foregroundStyle(.success).accessibilityHidden(true)
      } else if let detail {
        Text(verbatim: detail).typeStyle(.data).foregroundStyle(.mutedForeground)
      }
    }
  }

  let lessons: [Lesson]
  var busy: String?
  let open: (Lesson) -> Void

  @Environment(\.dynamicTypeSize) private var size
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    VStack(spacing: 0) {
      ForEach(lessons) { lesson in
        LessonButton(lesson: lesson, open: open) {
          row(lesson)
            .coveredBySpinner(busy == lesson.id, alignment: .trailing)
            .contentShape(.rect)
        }
      }
    }
    .layoutBlock(.rows(.listGroup))
  }

  private func row(_ lesson: Lesson) -> some View {
    let cap = TypeStyle.rowTitle.uiFont(size, legibility: legibility).capHeight
    return MarkedRow(stackedSpacing: 8) {
      lesson.picture(side: Self.markSize)
        .layoutPart(.mark)
        .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + cap / 2 }
    } content: {
      Text(verbatim: lesson.title)
        .layoutPart(.label, text: Text(verbatim: lesson.title))
        .typeStyle(lesson.done ? .body : .rowTitle)
        .wholeWords(lesson.title, in: lesson.done ? .body : .rowTitle)
        .foregroundStyle(lesson.done ? .mutedForeground : Color(.foreground))
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
    } end: {
      if lesson.done || lesson.detail != nil {
        lesson.end.layoutPart(lesson.done ? .end : .value)
      }
    }
    .padding(.vertical, 8)
    .layoutRow(.listGroup)
  }
}

private struct LessonButton<Label: View>: View {
  let lesson: StageLessons.Lesson
  let open: (StageLessons.Lesson) -> Void
  @ViewBuilder let label: Label

  var body: some View {
    Button {
      open(lesson)
    } label: {
      label
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text(verbatim: lesson.title))
    .accessibilityValue(value)
  }

  private var value: Text {
    if lesson.known { return Text(.passedOver) }
    return lesson.done
      ? Text(
        "Done", tableName: "Plan",
        comment: "[completion-status] Spoken state of a lesson done")
      : Text(verbatim: lesson.detail ?? "")
  }
}

/// Each lesson as a card: its picture, its name and, in the corner, what its row has at its end.
private struct LessonCards: View {
  let lessons: [StageLessons.Lesson]
  let busy: String?
  let open: (StageLessons.Lesson) -> Void

  var body: some View {
    ForEach(lessons) { lesson in
      LessonButton(lesson: lesson, open: open) {
        VStack(spacing: 18) {
          lesson.picture(side: 96)
          name(lesson)
        }
        .padding(EdgeInsets(top: 32, leading: 12, bottom: 24, trailing: 12))
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .overlay(alignment: .topTrailing) {
          // A lesson that's waiting has nothing there for the spinner to cover.
          ZStack(alignment: .trailing) {
            Color.clear.frame(width: 16, height: 16)
            lesson.end
          }
          .coveredBySpinner(busy == lesson.id, alignment: .trailing)
          .padding(14)
        }
        .background(
          Color.muted.opacity(0.7), in: .rect(cornerRadius: Radius.xl, style: .continuous)
        )
        .contentShape(.rect(cornerRadius: Radius.xl, style: .continuous))
      }
    }
  }

  private func name(_ lesson: StageLessons.Lesson) -> some View {
    let style: TypeStyle = lesson.done ? .body : .rowTitle
    return Text(verbatim: lesson.title)
      .typeStyle(style)
      .wholeWords(lesson.title, in: style, alignment: .center, balanced: true)
      .foregroundStyle(lesson.done ? .mutedForeground : Color(.foreground))
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
  }
}

private struct LessonPlaceholder: View {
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
    LoadedLessonPicture(url: url) { picture in
      if let picture {
        picture.image(inColor: inColor)
      } else {
        LessonPlaceholder(side: side)
      }
    }
    .frame(width: side, height: side)
  }
}

/// Hands on a lesson's picture, and none until it's there.
private struct LoadedLessonPicture<Content: View>: View {
  let url: String
  @ViewBuilder let content: (LessonPicture?) -> Content
  @Environment(\.imageLoader) private var loader
  @State private var loaded: (url: String, picture: LessonPicture)?

  var body: some View {
    // A stack is there to load for even while its content draws nothing.
    ZStack {
      content(
        loaded?.url == url
          ? loaded?.picture : loader?.lessonPictures.object(forKey: url as NSString))
    }
    .task(id: url) {
      guard let loader else { return }
      await loader.loadLessonPicture(url)
      if !Task.isCancelled, let picture = loader.lessonPictures.object(forKey: url as NSString) {
        loaded = (url, picture)
      }
    }
  }
}
