import SwiftUI

extension EnvironmentValues {
  @Entry var passageBeside = false
}

/// What a question or a lesson screen gives the learner to look at beside their turn, which decides
/// whether a window without a hinge splits (`PaneSpace.panes(primaryShare:stacked:window:reading:)`).
struct SpreadReading: Equatable {
  /// A text of any length the question is about.
  var hasPassage = false
  /// Worth a side of a tablet: a text its questions share or a long one, a picture, a chart or a
  /// canvas. A title or a short line isn't, and sits right over its answers.
  var fillsPage = false

  static let page = Self(fillsPage: true)

  /// Texts together long enough, or a table or code tall enough, not to fit over their answers.
  static func isLong(_ texts: String?...) -> Bool {
    let text = texts.compactMap(\.self).joined(separator: "\n")
    let lines = text.split(whereSeparator: \.isNewline).filter { $0.contains { !$0.isWhitespace } }
    return text.count >= 400 || lines.count >= 8
  }
}

struct QuestionPageInsets: ViewModifier {
  @Environment(\.passageBeside) private var passageBeside
  @Environment(\.keyboardFillsWindow) private var keyboardFillsWindow

  private var isShort: Bool { passageBeside || keyboardFillsWindow }

  func body(content: Content) -> some View {
    content
      .scenePadding(isShort ? .horizontal : .all)
      .padding(.vertical, isShort ? 6 : 0)
  }
}

struct PaneSplit<Primary: View, Secondary: View, Single: View>: View {
  /// The primary pane's share of the width where there's no hinge.
  let primaryShare: CGFloat
  /// A question and the learner's turn read as one screen, so text too large for two pages makes
  /// it one column, even at a hinge (`PaneSpace.panes(primaryShare:stacked:window:reading:)`).
  let isSpread: Bool
  /// Only where a hinge makes two pages, as `PaneBeside`'s: elsewhere it's one column.
  let atHingeOnly: Bool
  let reading: SpreadReading
  @Environment(\.windowWidth) private var windowWidth
  @Environment(\.windowHeight) private var windowHeight
  let primary: Primary
  let secondary: Secondary
  let single: Single

  @Environment(\.stacksContent) private var isStacked

  init(
    primaryShare: CGFloat = 0.5,
    isSpread: Bool = false, atHingeOnly: Bool = false, reading: SpreadReading = .init(),
    @ViewBuilder primary: () -> Primary,
    @ViewBuilder secondary: () -> Secondary,
    @ViewBuilder single: () -> Single
  ) {
    self.primaryShare = primaryShare
    self.isSpread = isSpread
    self.atHingeOnly = atHingeOnly
    self.reading = reading
    self.primary = primary()
    self.secondary = secondary()
    self.single = single()
  }

  var body: some View {
    // A reader, so the panes are chosen in the same layout pass: a wide screen never shows the
    // one-column version first.
    GeometryReader { proxy in
      let space = PaneSpace(proxy)
      let panes =
        isSpread
        ? space.panes(
          primaryShare: primaryShare, stacked: isStacked,
          window: CGSize(width: windowWidth, height: windowHeight), reading: reading)
        : space.pages(primaryShare: primaryShare, stacked: isStacked, atHingeOnly: atHingeOnly)

      Group {
        if let panes {
          HStack(spacing: 0) {
            primary
              .frame(width: panes.primary)
              .frame(maxHeight: .infinity, alignment: .top)

            // The hinge is the secondary pane's safe area, like the camera's: its background runs
            // through it while its content and bars stay clear of it.
            secondary
              .safeAreaPadding(.leading, panes.gap)
              .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
          }
          .paneSplit(true)
          .environment(\.passageBeside, panes.passageBeside)
          // A list right under the bar has no top margin, but SwiftUI decides it once per
          // collection view and gives a pane one it kept off screen through a fold or resize,
          // which brings back the margin it had there: one page would start lower than the other.
          .contentMargins(.top, 0, for: .scrollContent)
        } else {
          single
            .safeAreaPadding(.trailing, space.lonePageInset)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }
}

/// A pane beside `content` wherever `PaneSplit` would split. Unlike `PaneSplit`'s builders,
/// `content` keeps its identity as the pane comes and goes, so a navigation stack in it keeps its
/// pages, and what the learner typed or opened on them, through a fold or a resize.
struct PaneBeside<Pane: View, Content: View>: View {
  var isAvailable = true
  /// Only where a hinge makes two pages, for what an open book shows beside a screen that's one
  /// column on a phone and a tablet.
  var atHingeOnly = false
  var paneEdge = HorizontalEdge.leading
  /// The leading side's share of the width where there's no hinge, as in `PaneSplit`.
  var primaryShare: CGFloat = 0.5
  /// Use the window's breakpoint when navigation takes part of the space offered to both panes.
  var pageBreakpointWidth: CGFloat?
  @ViewBuilder let pane: () -> Pane
  @ViewBuilder let content: (_ isBeside: Bool) -> Content

  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    GeometryReader { proxy in
      let panes =
        isAvailable
        ? PaneSpace(proxy).pages(
          primaryShare: primaryShare, stacked: isStacked, atHingeOnly: atHingeOnly,
          breakpointWidth: pageBreakpointWidth) : nil
      let isTrailingPane = panes != nil && paneEdge == .trailing

      HStack(spacing: 0) {
        if let panes, paneEdge == .leading {
          SeparateView(content: pane)
            .frame(width: panes.primary)
            .frame(maxHeight: .infinity, alignment: .top)
            // The pane comes back with a list kept off screen, as in `PaneSplit`.
            .contentMargins(.top, 0, for: .scrollContent)
        }

        SeparateView { content(panes != nil) }
          .safeAreaPadding(.leading, paneEdge == .leading ? panes?.gap ?? 0 : 0)
          .frame(width: isTrailingPane ? panes?.primary : nil)
          .frame(maxWidth: isTrailingPane ? nil : .infinity, maxHeight: .infinity, alignment: .top)
          // Level with the pane, as both of `PaneSplit`'s are.
          .contentMargins(.top, panes == nil ? nil : 0, for: .scrollContent)

        if let panes, paneEdge == .trailing {
          SeparateView(content: pane)
            .safeAreaPadding(.leading, panes.gap)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .contentMargins(.top, 0, for: .scrollContent)
        }
      }
      .paneSplit(panes != nil)
    }
  }
}

struct PaneSpace: Equatable {
  /// Every iPhone layout works at this width at standard text sizes. It doesn't grow with the text:
  /// where it would, a hinge sets the pages anyway, and elsewhere stacked content gets one column.
  static let minimumPane: CGFloat = 360

  /// Without a hinge, a page and what supports it go side by side only past the widest iPad in
  /// portrait (1032pt). Narrower, such as any iPad in portrait or a window that size, the page is
  /// one centered column with the phone's structure, as main's tablet portrait.
  static let minimumPagesWidth: CGFloat = 1040

  /// A window shorter than this, such as a phone in landscape, has no height to spare: it puts a
  /// passage beside its question, and any question beside its answers once two pages fit.
  static let shortWindowHeight: CGFloat = 480

  struct Panes: Equatable {
    var primary: CGFloat
    var gap: CGFloat
    var passageBeside = false
  }

  var width: CGFloat
  /// In the view's own leading-to-trailing coordinates, flat or folded.
  var hinge: ClosedRange<CGFloat>?
  /// The hinge while iPhone Duo is partially folded like a book: nothing may sit in it then.
  var fold: ClosedRange<CGFloat>?

  init(width: CGFloat, fold: ClosedRange<CGFloat>? = nil, hinge: ClosedRange<CGFloat>? = nil) {
    self.width = width
    self.fold = fold
    self.hinge = hinge ?? fold
  }

  init(_ proxy: GeometryProxy) {
    width = proxy.size.width

    // Reserved regions arrive in iOS 27.1; before it there's no hinge. Frames come mirrored for
    // right-to-left layouts, so they line up with the stacks they position.
    if #available(iOS 27.1, *) {
      let region =
        proxy
        .reservedRegions(kind: .division, options: .includeInactive)
        .first {
          $0.frame.height > $0.frame.width && $0.frame.minX > 0
            && $0.frame.maxX < proxy.size.width
        }

      hinge = region.map { $0.frame.minX...$0.frame.maxX }
      fold = region?.isActive == true ? hinge : nil
    }
  }

  /// A spread: a question and the learner's turn. One column where content stacks
  /// (`stacksContent`), whose text is too large for the two halves to read as one screen. Without
  /// a hinge, only a window wider than it's tall spreads: in portrait the turn fits under the
  /// question, and two halves would leave the bottom of both blank. A tall one, such as an iPad in
  /// landscape, also needs a `reading` that fills a page: a title alone would face its answers
  /// across an empty half.
  func panes(
    primaryShare: CGFloat, stacked: Bool, window: CGSize, reading: SpreadReading = .init()
  ) -> Panes? {
    guard !stacked else { return nil }
    guard hinge == nil else { return panes(primaryShare: primaryShare) }
    guard window.width > window.height else { return nil }

    let isShort = window.height > 0 && window.height < Self.shortWindowHeight
    if isShort, reading.hasPassage, width >= 560 {
      return Panes(primary: width / 2, gap: 0, passageBeside: true)
    }

    return isShort || reading.fillsPage ? panes(primaryShare: primaryShare) : nil
  }

  /// A page and what supports it. At a hinge they keep a page each at any text size: the hinge sets
  /// each page's width, about a phone's, and the text reflows inside it as on a phone. Elsewhere
  /// content that stacks gets one column, where a pane would be too narrow for it.
  func pages(
    primaryShare: CGFloat, stacked: Bool, atHingeOnly: Bool = false,
    breakpointWidth: CGFloat? = nil
  ) -> Panes? {
    if hinge != nil {
      return panes(primaryShare: primaryShare)
    }

    guard !stacked, !atHingeOnly, (breakpointWidth ?? width) >= Self.minimumPagesWidth else {
      return nil
    }

    guard breakpointWidth != nil else {
      return panes(primaryShare: primaryShare)
    }

    guard width >= 2 * Self.minimumPane else {
      return nil
    }

    let primary = min(max(width * primaryShare, Self.minimumPane), width - Self.minimumPane)
    return Panes(primary: primary, gap: 0)
  }

  /// What a column alone leaves out to keep to the page before the hinge: the hinge and the page
  /// after it.
  var lonePageInset: CGFloat {
    hinge.map { width - $0.lowerBound } ?? 0
  }

  func panes(primaryShare: CGFloat) -> Panes? {
    if let hinge {
      guard min(hinge.lowerBound, width - hinge.upperBound) >= Self.minimumPane else {
        return nil
      }

      return Panes(primary: hinge.lowerBound, gap: hinge.upperBound - hinge.lowerBound)
    }

    // A hundredth of a point of slack, so a share like 1 - 0.55 doesn't miss the minimum by a
    // floating-point rounding error.
    guard width * min(primaryShare, 1 - primaryShare) >= Self.minimumPane - 0.01 else {
      return nil
    }

    return Panes(primary: width * primaryShare, gap: 0)
  }
}

extension PaneSpace {
  struct Column: Equatable {
    var width: CGFloat
    var spacing: CGFloat
  }

  /// The same number of columns on each side, so the grid stays even, with the hinge as the gap
  /// between the halves, flat or folded.
  func columnsAroundHinge(minimum: CGFloat, spacing: CGFloat) -> [Column]? {
    guard let hinge else {
      return nil
    }

    let leading = hinge.lowerBound
    let trailing = width - hinge.upperBound
    let perSide = max(
      Int(((min(leading, trailing) + spacing) / (minimum + spacing)).rounded(.down)), 1)

    func side(_ room: CGFloat, spacingAfter: CGFloat) -> [Column] {
      let column = (room - CGFloat(perSide - 1) * spacing) / CGFloat(perSide)
      return (0..<perSide).map {
        Column(width: column, spacing: $0 == perSide - 1 ? spacingAfter : spacing)
      }
    }

    return side(leading, spacingAfter: hinge.upperBound - hinge.lowerBound)
      + side(trailing, spacingAfter: 0)
  }
}

extension EnvironmentValues {
  @Entry var isPaneSplit = false
}

extension View {
  /// Says whether what's inside is laid out as two panes: to the views inside, and to a bar over
  /// the screen (`taskProgressBar(_:)`), which then spans both.
  func paneSplit(_ isSplit: Bool) -> some View {
    environment(\.isPaneSplit, isSplit)
      // A list that isn't the screen's root gets UIKit's 8pt margin, not the screen's.
      .transformEnvironment(\.listRowMargin) { margin in
        if isSplit {
          margin = regularListMargin
        }
      }
      .preference(key: PaneSplitKey.self, value: isSplit)
  }
}

struct PaneSplitKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
  }
}
