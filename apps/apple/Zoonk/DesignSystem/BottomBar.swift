import SwiftUI
import UIKit

extension View {
  /// Main's `BottomBar`: the one home of a screen's main action, pinned at the bottom in a
  /// `safeAreaBar` on the page's background under a hairline, so content scrolls out of sight under
  /// it and never shows through its see-through outline buttons. Its buttons are 44pt,
  /// 8pt apart, the main action last (or followed only by a task's Ask) and taking the room the
  /// others leave on its line (`BarLines`). In a wide window (`WideBar`) the lines end at the bar's
  /// end, each button at its own width instead. Its one line (`note`) floats over the screen just
  /// above the bar, so the bar and its buttons never move when it shows.
  ///
  /// After a check the bar is the verdict (`band`): it grows upward in the verdict's tint, so the
  /// screen above gets shorter and the buttons stay where they were. `BarBand.arrives` plays that
  /// rise for the verdict a press just earned; a verdict shown again is still.
  func bottomBar<Actions: View>(
    note: BarNote? = nil, band: BarBand? = nil, @ViewBuilder _ actions: () -> Actions
  ) -> some View {
    modifier(BottomBarPlacement(note: note, band: band, actions: actions()))
  }
}

/// What a bottom bar holds over its buttons after a check: a `VerdictBar` in its tone.
struct BarBand {
  let tone: VerdictTone
  var arrives = false
  let content: AnyView

  init(tone: VerdictTone, arrives: Bool = false, @ViewBuilder content: () -> some View) {
    self.tone = tone
    self.arrives = arrives
    self.content = AnyView(content())
  }
}

/// A band over a bar's buttons, short in a window short for its text. In a bar that would pass half
/// the window (`barHalfWindowCap`) it scrolls, so a short screen keeps its question and the buttons.
struct BarBandView: View {
  let band: BarBand

  @Environment(\.windowHeight) private var windowHeight
  /// Main's `em` in its `height < 36em`: the reader's own text size.
  @ScaledMetric(relativeTo: .body) private var em = 16.0

  var body: some View {
    ViewThatFits(in: .vertical) {
      content
      BandScroll {
        content
      }
    }
    .transition(.move(edge: .bottom).combined(with: .opacity))
  }

  private var content: some View {
    band.content
      .environment(\.verdictBarIsShort, windowHeight > 0 && windowHeight < 36 * em)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A band past its room: it scrolls, fading where more waits below.
private struct BandScroll<Content: View>: View {
  @ViewBuilder let content: Content

  @State private var hasMore = true

  var body: some View {
    ScrollView {
      content
    }
    .scrollBounceBehavior(.basedOnSize)
    .onScrollGeometryChange(for: Bool.self) { scroll in
      scroll.contentOffset.y + scroll.containerSize.height < scroll.contentSize.height - 1
    } action: { _, hasMore in
      self.hasMore = hasMore
    }
    .mask {
      VStack(spacing: 0) {
        Color.black
        LinearGradient(
          colors: [.black, hasMore ? .clear : .black], startPoint: .top, endPoint: .bottom
        )
        .frame(height: 32)
      }
    }
  }
}

extension View {
  /// A bar with a band never takes more than half the window: its band scrolls inside the rest.
  func barHalfWindowCap() -> some View {
    modifier(BarHalfWindowCap())
  }
}

private struct BarHalfWindowCap: ViewModifier {
  @Environment(\.windowHeight) private var windowHeight

  func body(content: Content) -> some View {
    HeightCap(cap: windowHeight > 0 ? windowHeight / 2 : nil) {
      content
    }
  }
}

/// Offers its view no more than `cap` and keeps the view's own height under it, where a
/// `frame(maxHeight:)` would take the whole cap.
private struct HeightCap: Layout {
  let cap: CGFloat?

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    subviews.first?.sizeThatFits(capped(proposal)) ?? .zero
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(
      at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: bounds.height))
  }

  private func capped(_ proposal: ProposedViewSize) -> ProposedViewSize {
    guard let cap else { return proposal }
    return ProposedViewSize(width: proposal.width, height: min(proposal.height ?? cap, cap))
  }
}

extension View {
  /// The bar rises into a verdict a press just earned; one shown again is still.
  func bandArrival(_ band: BarBand?) -> some View {
    modifier(BandArrival(band: band))
  }
}

private struct BandArrival: ViewModifier {
  let band: BarBand?

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func body(content: Content) -> some View {
    content.animation(
      band?.arrives == true && !reduceMotion ? .easeOut(duration: 0.2) : nil, value: band?.tone)
  }
}

/// Reads the screen's readable columns for the bar.
private struct BottomBarPlacement<Actions: View>: ViewModifier {
  let note: BarNote?
  let band: BarBand?
  let actions: Actions

  @Environment(\.stacksContent) private var isStacked
  @Environment(\.isTaskScreen) private var isTask
  @Environment(\.windowWidth) private var windowWidth
  @State private var columns: [ColumnMargins] = []
  @State private var listMargins: NSDirectionalEdgeInsets?

  private var column: ColumnMargins? { columns.count == 1 ? columns.first : nil }
  private var isWide: Bool { WideBar.isWide(windowWidth: windowWidth, isStacked: isStacked) }

  func body(content: Content) -> some View {
    content
      .barNote(note) {
        $0.barNoteLines(isWide: isWide).barColumn(column, listMargins: listMargins, isTask: isTask)
      }
      .onPreferenceChange(ColumnMarginsKey.self) { columns = $0 }
      .safeAreaBar(edge: .bottom) {
        Group(subviews: actions) { buttons in
          // A bar whose buttons all hide takes no room unless it has a note.
          if !buttons.isEmpty || note != nil {
            bar
          }
        }
        .bandArrival(band)
      }
      // A soft edge would fade the page above the bar's hairline, over the backing it ends at.
      .scrollEdgeEffectStyle(.hard, for: .bottom)
  }

  private var bar: some View {
    VStack(spacing: 0) {
      if let band {
        BarBandView(band: band)
          .barColumn(column, listMargins: listMargins, isTask: isTask)
          .padding(.top, 16)
      }

      // Main's bar: a second action too long to share the row ("Ich weiß es noch nicht"), or any
      // beside a way back, sits on its own line above the main action.
      BarLines(spacing: 8, isWide: isWide) {
        actions
      }
      .buttonSizing(.flexible)
      .controlSize(.large)
      .layoutAnchor("bar")
      .environment(\.mainActionFillsRow, !isWide)
      .environment(\.mainActionMinWidth, isWide ? WideBar.mainActionMinWidth : nil)
      .frame(maxWidth: .infinity)
      .barColumn(column, listMargins: listMargins, isTask: isTask)
      .scenePadding(.vertical)
    }
    .barHalfWindowCap()
    .background(ListMarginsReader { listMargins = $0 })
    .keepsOffFold()
    .barBackdrop(hairline: note == nil, tone: band?.tone)
  }
}

extension View {
  /// Main's bar note: it starts where the buttons do on a phone and ends with them on a wide bar.
  func barNoteLines(isWide: Bool) -> some View {
    typeStyle(.body)
      .multilineTextAlignment(isWide ? .trailing : .leading)
      .frame(maxWidth: .infinity, alignment: isWide ? .trailing : .leading)
  }

  /// A bar note's own room and backing, under the hairline that moves above it: one distance from
  /// the note to the buttons on every bar.
  func barNoteBackdrop() -> some View {
    padding(.top, 12)
      .padding(.bottom, 4)
      .background {
        Color(.background)
          .overlay(alignment: .top) { Divider() }
      }
  }
}

extension View {
  /// Main's bar: the page's background from its hairline to the screen's edge. The system's edge
  /// effect alone leaves a list's section header sharp under the buttons, drawn above it.
  /// With a verdict's `tone` it takes the tone's tint and a line in its color instead.
  func barBackdrop(hairline: Bool = true, tone: VerdictTone? = nil) -> some View {
    background {
      Color(.background)
        .overlay {
          if let tone { tone.tint }
        }
        .overlay(alignment: .top) {
          if let tone {
            Rectangle().fill(tone.line).frame(height: 3)
          } else if hairline {
            Divider()
          }
        }
        .ignoresSafeArea(edges: .bottom)
    }
  }

  /// The page's bottom overlay ends at the bar and can receive taps on note actions.
  func barNote(
    _ note: BarNote?,
    @ViewBuilder column: (BarNote) -> some View
  ) -> some View {
    overlay(alignment: .bottom) {
      if let note {
        column(note)
          .barNoteBackdrop()
      }
    }
    .announcesStatus(note?.politeLine)
  }

}

/// Main's bar from its `lg`, a window at least that wide: the main action sits at the bar's end, at
/// least `mainActionMinWidth` wide. Narrower, as any iPad in portrait (`PaneSpace`), the bar is a
/// phone's, with "I don't know yet" above the way back.
enum WideBar {
  static let mainActionMinWidth: CGFloat = 160

  static func isWide(windowWidth: CGFloat, isStacked: Bool) -> Bool {
    windowWidth >= PaneSpace.minimumPagesWidth && !isStacked
  }
}

extension View {
  /// Measures the window for the bars in it (`windowWidth`, `windowHeight`): on the window's root,
  /// so a sheet's bar follows the window as main's follows the viewport.
  func measuresWindow() -> some View {
    modifier(WindowReader())
  }
}

private struct WindowReader: ViewModifier {
  @State private var size = CGSize.zero

  func body(content: Content) -> some View {
    content
      .environment(\.windowWidth, size.width)
      .environment(\.windowHeight, size.height)
      .onGeometryChange(for: CGSize.self, of: \.size) { size = $0 }
  }
}

extension EnvironmentValues {
  /// The window's width, as main's breakpoints read the viewport's.
  @Entry var windowWidth: CGFloat = 0
  /// The window's height, as main's `height` queries read the viewport's: never the page left above
  /// a bar, which a verdict's band shortens.
  @Entry var windowHeight: CGFloat = 0
  /// In a narrow bottom bar, the main action takes the room its row's other buttons
  /// leave.
  @Entry var mainActionFillsRow = false
  /// In a wide bottom bar, the main action's least width.
  @Entry var mainActionMinWidth: CGFloat?
}

/// A bottom bar's one line over its buttons: what a tap couldn't do, or a status the screen waits on
/// (muted), with at most one small action such as "Retry". As main's bar, whose note sits in a live
/// region that stays on screen, VoiceOver reads a status as it shows, but not one the screen opens
/// with.
struct BarNote: View {
  enum Tone {
    /// Read out at once, over what VoiceOver is saying.
    case failure
    case status
    /// A failure the screen is still working through, such as an answer being sent again: drawn as
    /// a failure, read as a status.
    case waiting
  }

  struct Action {
    let label: Text
    var isEnabled = true
    var isQuiet = false
    let perform: () -> Void
  }

  private let heading: AttributedString?
  private let message: AttributedString
  /// A note drawn by its own view, which reads out its own changes.
  private var content: AnyView?
  let tone: Tone
  let action: Action?

  init(_ message: LocalizedStringResource, tone: Tone = .failure, action: Action? = nil) {
    self.init(nil, AttributedString(localized: message), tone: tone, action: action)
  }

  /// For words already localized, such as a server's message.
  init(_ message: String, tone: Tone = .failure, action: Action? = nil) {
    self.init(nil, AttributedString(message), tone: tone, action: action)
  }

  init(heading: LocalizedStringResource, _ message: LocalizedStringResource) {
    self.init(
      AttributedString(localized: heading), AttributedString(localized: message), tone: .status,
      action: nil)
  }

  /// A note that changes on its own, such as a wait following its run.
  init(@ViewBuilder content: () -> some View) {
    self.init(nil, AttributedString(), tone: .status, action: nil)
    self.content = AnyView(content())
  }

  private init(
    _ heading: AttributedString?, _ message: AttributedString, tone: Tone, action: Action?
  ) {
    self.heading = heading
    self.message = message
    self.tone = tone
    self.action = action
  }

  /// What the bar reads politely as this note shows or changes; a failure reads itself at once.
  var politeLine: String? {
    guard [.status, .waiting].contains(tone), content == nil else { return nil }
    return [heading, message].compactMap { $0.map { String($0.characters) } }.joinedSentences()
  }

  var body: some View {
    if let content {
      content
    } else if let heading {
      GateWords(title: Text(heading), line: Text(message))
    } else {
      line
    }
  }

  private var line: some View {
    HStack(spacing: 12) {
      switch tone {
      case .failure:
        FailureLine(message: message)
      case .status:
        Text(message)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: action?.isQuiet == true ? .infinity : nil, alignment: .leading)
      case .waiting:
        Text(message)
          .foregroundStyle(.destructiveText)
      }

      if let action {
        Button(action: action.perform) {
          action.label
        }
        .buttonStyle(action.isQuiet ? .ghost.onEdge(.trailing) : .outline)
        .controlSize(.small)
        .disabled(!action.isEnabled)
      }
    }
  }
}

extension View {
  /// The bar lines up with the screen's one readable column, such as a list's 768pt one on iPad,
  /// so both its note and actions end where the rows do.
  @ViewBuilder
  fileprivate func barColumn(
    _ column: ColumnMargins?, listMargins: NSDirectionalEdgeInsets?, isTask: Bool
  ) -> some View {
    if let column {
      // A list's rows sit in the system's margins inside its column (20pt on a wide phone), not
      // the scene's padding (16pt).
      if let listMargins {
        padding(.leading, column.leading + listMargins.leading)
          .padding(.trailing, column.trailing + listMargins.trailing)
      } else {
        padding(.leading, column.leading)
          .padding(.trailing, column.trailing)
          .scenePadding(.horizontal)
      }
    } else if isTask {
      frame(maxWidth: 680)
        .frame(maxWidth: .infinity)
        .scenePadding(.horizontal)
    } else {
      // A page without a list, such as an empty state, keeps the page's column, where its list
      // would end.
      padding(.leading, listMargins?.leading ?? 16)
        .padding(.trailing, listMargins?.trailing ?? 16)
        .pageColumnFrame()
    }
  }

  /// Main's task column: at most 680pt wide, centered on the screen, inside the scene's margins.
  func taskColumn(alignment: Alignment = .center) -> some View {
    frame(maxWidth: 680, alignment: alignment)
      .frame(maxWidth: .infinity)
      .scenePadding()
  }
}

/// The system's least margins for a screen's content, the ones a list lays its rows in, read from
/// the controller that holds the bar as they change with the width.
private struct ListMarginsReader: UIViewRepresentable {
  let report: (NSDirectionalEdgeInsets) -> Void

  func makeUIView(context: Context) -> MarginsView {
    let view = MarginsView()
    view.report = report
    view.isUserInteractionEnabled = false
    return view
  }

  func updateUIView(_ view: MarginsView, context: Context) {
    view.report = report
  }

  final class MarginsView: UIView {
    var report: ((NSDirectionalEdgeInsets) -> Void)?
    private var reported: NSDirectionalEdgeInsets?

    override func layoutSubviews() {
      super.layoutSubviews()

      // The controller that holds the bar, such as a sheet's, whose margins can be narrower than the
      // window's.
      var responder: UIResponder? = self
      while let next = responder, !(next is UIViewController) { responder = next.next }

      guard
        let margins = (responder as? UIViewController ?? window?.rootViewController)?
          .systemMinimumLayoutMargins,
        margins != reported
      else { return }

      reported = margins
      // Reported after layout, so a margin change lays the bar out once more, not within this pass.
      DispatchQueue.main.async { [report] in report?(margins) }
    }
  }
}
