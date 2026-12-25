import SwiftUI

extension TypeStyle {
  /// Main's stage title at large widths (`lg:text-5xl`).
  static let wideStageTitle = TypeStyle(
    size: 48, relativeTo: .largeTitle, weight: .semibold, tracking: -0.03, lineHeight: 1.1)
  /// Main's stage readout at large widths (`lg:[--readout-size:3.5rem]`).
  static let wideStageReadout = TypeStyle(
    size: 56, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
  /// A number that is the stage's object, such as the Brain Power a call earned (`text-7xl`).
  static let stageObjectReadout = TypeStyle(
    size: 72, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
  /// The same at large widths (`lg:text-8xl`).
  static let wideStageObjectReadout = TypeStyle(
    size: 96, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
}

/// Main's stage at `lg`: a regular width and height, where the stage's type and room grow. A page of
/// an open book is as wide as a phone.
private struct StageWidth: DynamicProperty {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height
  @Environment(\.isPaneSplit) private var isPaneSplit

  var isWide: Bool { width == .regular && height == .regular && !isPaneSplit }
}

private struct StageIsWide: ViewModifier {
  private let stage = StageWidth()

  let apply: (Bool) -> TypeStyle

  init(apply: @escaping (Bool) -> TypeStyle) {
    self.apply = apply
  }

  func body(content: Content) -> some View {
    content.typeStyle(apply(stage.isWide))
  }
}

extension View {
  /// A stage readout's number: 40 on a phone, 56 on a wide stage.
  func stageReadoutStyle() -> some View {
    modifier(StageIsWide { $0 ? .wideStageReadout : .momentReadout })
  }

  /// A number that is the stage's object: 72 on a phone, 96 on a wide stage.
  func stageObjectReadoutStyle() -> some View {
    modifier(StageIsWide { $0 ? .wideStageObjectReadout : .stageObjectReadout })
  }

  /// Main's `StageLabel`: the line under a stage's title, a step larger on a wide screen.
  func stageLabel() -> some View {
    modifier(StageIsWide { $0 ? .wideStageLabel : .reading })
  }

  /// A quiet name over a stage's object, such as "Stage 4" over its bar: 14, 16 on a wide stage.
  func stageSmallLabel() -> some View {
    modifier(StageIsWide { $0 ? .reading : .body })
  }

  /// A stage readout that follows the object rather than leading: 24 on a phone, 32 on a wide stage.
  func stageSmallReadoutStyle() -> some View {
    modifier(StageIsWide { $0 ? .wideSmallStageReadout : .readout })
  }
}

extension TypeStyle {
  /// Main's stage label at large widths (`lg:text-xl`).
  fileprivate static let wideStageLabel = TypeStyle(
    size: 20, relativeTo: .title3, weight: .regular, lineHeight: 1.4)
  fileprivate static let wideSmallStageReadout = TypeStyle(
    size: 32, relativeTo: .title, weight: .semibold, tracking: -0.04, isTabular: true)
}

/// Main's stage: one object, its title, then what it holds, centered on the page.
struct Stage<Object: View, Readouts: View>: View {
  let title: Text
  let titleWords: String?
  /// A word over the title, such as "Rematch".
  let kicker: Text?
  /// The line right under the title, such as what kind of call it was (main's `StageLabel` beside
  /// its title).
  let detail: Text?
  /// Whether VoiceOver reads the object. Most are pictures the title already names.
  let objectSpeaks: Bool
  let object: Object
  let readouts: Readouts

  init(
    title: some PageTitleSource, kicker: Text? = nil, detail: Text? = nil,
    objectSpeaks: Bool = false, @ViewBuilder object: () -> Object,
    @ViewBuilder readouts: () -> Readouts
  ) {
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.kicker = kicker
    self.detail = detail
    self.objectSpeaks = objectSpeaks
    self.object = object()
    self.readouts = readouts()
  }

  var body: some View {
    CenteredStage {
      object
        .accessibilityHidden(!objectSpeaks)
    } title: {
      VStack(spacing: 12) {
        if let kicker {
          Chip(kicker)
        }

        title
          .stageTitle(titleWords, alignment: .center)
          .resultStepTitle()
      }
    } under: {
      VStack(spacing: 32) {
        if let detail {
          detail
            .stageLabel()
            .foregroundStyle(.mutedForeground)
        }

        readouts
      }
    }
  }
}

/// Main's `StageTitle`: a page title's size on a phone, 48 on a wide stage.
private struct StageTitleStyle: ViewModifier {
  private let stage = StageWidth()

  let words: String?
  let alignment: Alignment

  init(words: String?, alignment: Alignment) {
    self.words = words
    self.alignment = alignment
  }

  func body(content: Content) -> some View {
    let style: TypeStyle = stage.isWide ? .wideStageTitle : .pageTitle

    content
      .typeStyle(style)
      .wholeWords(words, in: style, alignment: alignment, balanced: true)
  }
}

extension View {
  func stageTitle(_ words: String?, alignment: Alignment = .leading) -> some View {
    modifier(StageTitleStyle(words: words, alignment: alignment))
  }
}

/// A page's list that opens with a `CenteredStage`, whose rows run on under its title.
struct StageList<Content: View>: View {
  @ViewBuilder let content: Content

  @Environment(\.stagePage) private var page
  @State private var room: CGFloat = 0

  var body: some View {
    ZoonkList {
      content
    }
    .environment(\.stageRoom, room)
    .onScrollGeometryChange(for: CGFloat.self) { [page] scroll in
      let (top, bottom) = (scroll.contentInsets.top, scroll.contentInsets.bottom)
      // On an open book the words are level with the object on the page beside them, which has no bar.
      return scroll.containerSize.height - top - (page == .words ? top : bottom)
    } action: { _, height in
      room = height
    }
  }
}

extension EnvironmentValues {
  /// How tall the room between a `StageList`'s bars is; nil outside one, where the page centers the
  /// stage itself (`FillingScrollView`).
  @Entry fileprivate var stageRoom: CGFloat?
  /// Which part of a stage this page of an open book holds; nil where one page holds it whole.
  @Entry var stagePage: StagePage?
}

/// An open book's pages: a stage's object before the hinge, its title and what's under it after.
enum StagePage {
  case object
  case words
}

/// One of the two pages a story's screen takes at a hinge (`PaneSplit`). Elsewhere the first holds the
/// whole screen and the second nothing.
struct StagePageContent<Content: View>: View {
  let page: StagePage
  @ViewBuilder let content: Content

  @Environment(\.isPaneSplit) private var isPaneSplit

  var body: some View {
    if isPaneSplit {
      content.environment(\.stagePage, page)
    } else if page == .object {
      content
    }
  }
}

/// Main's centered stage. The object and what's under the title keep rooms of one height, so the
/// title holds its place from one screen to the next, whatever stands over or under it.
struct CenteredStage<Object: View, Title: View, Under: View>: View {
  @Environment(\.stageRoom) private var room
  @Environment(\.stagePage) private var page
  @Environment(\.windowHeight) private var windowHeight

  private let stage = StageWidth()

  let object: Object
  let title: Title
  let under: Under

  init(
    @ViewBuilder object: () -> Object, @ViewBuilder title: () -> Title,
    @ViewBuilder under: () -> Under
  ) {
    self.object = object()
    self.title = title()
    self.under = under()
  }

  var body: some View {
    Group {
      if page == .object {
        object
      } else {
        StageRooms(room: room, size: size) {
          VStack {
            if page == nil { object }
          }
          VStack { title }
          VStack(spacing: 12) { under }
        }
      }
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .rowInsets(.all, 0)
    .listRowSeparator(.hidden)
  }

  private var size: StageRooms.Size {
    if page == .words { return .words }
    if isShortStage(windowHeight) { return .short }
    return stage.isWide ? .wide : .phone
  }
}

/// `CenteredStage`'s object, title and what's under it, at main's `Stage` rooms.
private struct StageRooms: Layout {
  struct Size {
    /// The object's room, its floor included.
    let object: CGFloat
    let overTitle: CGFloat
    let underTitle: CGFloat
    /// What's under the title keeps this much, the gap over it included.
    let under: CGFloat
    let foot: CGFloat
    /// Between what's under the title and a list's next row, over the row's own padding.
    let overRows: CGFloat = 12

    static let words = Size(object: 0, overTitle: 0, underTitle: 12, under: 0, foot: 0)
    static let short = Size(object: 0, overTitle: 12, underTitle: 12, under: 0, foot: 16)
    static let phone = Size(object: 256, overTitle: 24, underTitle: 12, under: 100, foot: 64)
    static let wide = Size(object: 320, overTitle: 40, underTitle: 16, under: 120, foot: 64)
  }

  /// Nil leaves the centering to the page, so the stage is as tall as its rooms.
  let room: CGFloat?
  let size: Size

  /// The object stands this far over its room's floor.
  private let floor: CGFloat = 8

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? subviews.map { $0.sizeThatFits(.unspecified).width }.max() ?? 0
    let places = places(width: width, subviews)

    return CGSize(width: width, height: places.end)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let places = places(width: bounds.width, subviews)

    for (subview, top) in zip(subviews, [places.object, places.title, places.under]) {
      subview.place(
        at: CGPoint(x: bounds.midX, y: bounds.minY + top), anchor: .top,
        proposal: ProposedViewSize(width: bounds.width, height: nil))
    }
  }

  private func places(width: CGFloat, _ subviews: Subviews)
    -> (object: CGFloat, title: CGFloat, under: CGFloat, end: CGFloat)
  {
    let heights = subviews.map {
      $0.sizeThatFits(ProposedViewSize(width: width, height: nil)).height
    }
    let (object, title, under) = (heights[0], heights[1], heights[2])
    let objectRoom = object > 0 ? max(size.object, object + floor) : size.object
    let toTitleEnd = objectRoom + size.overTitle + title
    // A short stage keeps no room under the title, so what's there counts as it is. On an open book's
    // page only the title counts, level with its object, and the rest runs on.
    let underRoom =
      size.foot > 0 && size.under == 0 && under > 0 ? size.underTitle + under : size.under
    let top = room.map { max(0, ($0 - toTitleEnd - underRoom - size.foot) / 2) } ?? 0
    let titleEnd = top + toTitleEnd
    let underTop = titleEnd + size.underTitle
    let wordsEnd = under > 0 ? underTop + under + size.overRows : titleEnd
    let end = room == nil ? max(wordsEnd, titleEnd + size.under) + size.foot : wordsEnd

    return (top + objectRoom - floor - object, titleEnd - title, underTop, end)
  }
}

/// Main's stage `Readout`: a drawn value over its words.
struct StageReadout<Value: View>: View {
  let label: Text
  var compact = false
  /// A value set at `stageSmallReadoutStyle`, which needs no room for a full readout.
  var small = false
  @ViewBuilder let value: Value

  var body: some View {
    VStack(spacing: compact ? 4 : 8) {
      ZStack {
        if !compact, !small {
          Text(verbatim: "0")
            .stageReadoutStyle()
            .hidden()
        }
        value
      }
      .frame(minHeight: compact ? nil : 44)
      .accessibilityHidden(true)
      label
        .typeStyle(compact ? .note : .body)
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center)
    }
    .layoutBlock(.readout, text: label)
    .accessibilityElement(children: .combine)
  }
}

/// A row of stage readouts; a line that must stand alone (a rematch) takes a row of its own.
struct StageReadouts<Content: View>: View {
  private let stage = StageWidth()

  let content: Content

  init(@ViewBuilder content: () -> Content) {
    self.content = content()
  }

  var body: some View {
    FlowLayout(
      spacing: stage.isWide ? 56 : 32, alignment: .top,
      rowAlignment: .center, rowSpacing: 16
    ) {
      content
    }
    .frame(maxWidth: .infinity)
    .stageReadoutRoom()
  }
}

extension View {
  /// The room main keeps between a stage's title and its figures, past a label's.
  func stageReadoutRoom() -> some View {
    modifier(StageReadoutRoom())
  }
}

private struct StageReadoutRoom: ViewModifier {
  @Environment(\.windowHeight) private var windowHeight

  func body(content: Content) -> some View {
    content.padding(.top, isShortStage(windowHeight) ? 4 : 20)
  }
}

/// Main's short stage (a phone on its side), which keeps no room for what isn't drawn.
func isShortStage(_ windowHeight: CGFloat) -> Bool {
  windowHeight > 0 && windowHeight < 36 * 16
}

struct StageBrainPower: View {
  let points: Int
  /// After a lesson, where the stage's bar is the object: 24 on a phone.
  var isSmall = false

  var body: some View {
    StageReadout(
      label: Text(
        "Brain Power", tableName: "Session", comment: "Beside the Brain Power a task earned"),
      small: isSmall
    ) {
      Group {
        if isSmall {
          EarnedNumber(value: points).stageSmallReadoutStyle()
        } else {
          EarnedNumber(value: points).stageReadoutStyle()
        }
      }
      .foregroundStyle(.brainText)
    }
    .accessibilityLabel(
      Text(
        "+\(points) Brain Power", tableName: "Session",
        comment: "Spoken: the Brain Power a task earned"))
  }
}

/// Main's `start` stage (the next level): its line of stops stands a set distance under the
/// header, in a room of its own, so the title under it holds its place; a short window keeps only a
/// little of it. On an open book the words start level with it on their own page.
private struct StageStartRoom: ViewModifier {
  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.stagePage) private var page

  func body(content: Content) -> some View {
    content
      .frame(minHeight: page == .words ? nil : isShort ? 96 : 160)
      .padding(.top, isShort ? 8 : min(max(32, windowHeight * 0.14), 144))
  }

  private var isShort: Bool { isShortStage(windowHeight) }
}

extension View {
  func stageStartRoom() -> some View {
    modifier(StageStartRoom())
  }
}

/// The words of a `start` stage: a chip that says what kind of thing it is, with a quiet value at the
/// line's end, its title and at most one line.
struct StageStartWords: View {
  var chip: Text?
  var value: Text?
  let title: Text
  let titleWords: String?
  /// Under a page's own title, such as a finished goal's Today, the title is a block's, a size
  /// under the page's, as main's is.
  var isUnderTitle = false
  var line: String?

  init(
    chip: Text? = nil, value: Text? = nil, title: some PageTitleSource, isUnderTitle: Bool = false,
    line: String? = nil
  ) {
    self.chip = chip
    self.value = value
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.isUnderTitle = isUnderTitle
    self.line = line
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if chip != nil || value != nil {
        HStack(alignment: .center, spacing: 12) {
          if let chip {
            Chip(chip)
          }

          Spacer(minLength: 0)

          value
            .typeStyle(.data)
            .monospacedDigit()
            .foregroundStyle(.mutedForeground)
        }
      }

      Group {
        if isUnderTitle {
          title
            .typeStyle(.section)
            .wholeWords(titleWords, in: .section, balanced: true)
        } else {
          title
            .stageTitle(titleWords)
        }
      }
      .accessibilityAddTraits(.isHeader)

      if let line {
        Text(verbatim: line)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    // The list sized it short at accessibility sizes and cut the title to one line.
    .fixedSize(horizontal: false, vertical: true)
    .layoutBlock(.card)
  }
}
