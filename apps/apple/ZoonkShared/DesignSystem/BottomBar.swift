import SwiftUI
import UIKit

extension View {
  /// In a sheet (`zoonkSheet()`) the bar is the sheet's footer: on a phone its buttons stack with
  /// the main one on top (`BarLines`).
  func bottomBar<Actions: View>(
    note: BarNote? = nil, band: BarBand? = nil, @ViewBuilder _ actions: () -> Actions
  ) -> some View {
    modifier(BottomBarPlacement(shownNote: note, band: band, actions: actions()))
  }
}

struct BarBand {
  let tone: VerdictTone
  var arrives = false
  let content: AnyView
  /// A button the band's words ask for, on its own line under them: it stays in reach while the
  /// words scroll.
  var foot: AnyView?

  init(tone: VerdictTone, arrives: Bool = false, @ViewBuilder content: () -> some View) {
    self.tone = tone
    self.arrives = arrives
    self.content = AnyView(content())
  }

  init(
    tone: VerdictTone, arrives: Bool = false, @ViewBuilder content: () -> some View,
    @ViewBuilder foot: () -> some View
  ) {
    self.init(tone: tone, arrives: arrives, content: content)
    self.foot = AnyView(foot())
  }
}

struct BarBandView: View {
  let band: BarBand

  @Environment(\.windowHeight) private var windowHeight
  @ScaledMetric(relativeTo: .body) private var em = 16.0

  /// Main's band: its words take at most half the window and scroll past it, fading where more
  /// waits, and the buttons under them never count toward that half. Squeezed further, the words
  /// keep their first lines, the verdict's own line and a little more.
  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollsPast(cap: windowHeight > 0 ? windowHeight / 2 : nil, floor: 4 * em) {
        content
      }

      band.foot
    }
    .transition(.modifier(active: BandUncovering(shown: 0), identity: BandUncovering(shown: 1)))
  }

  private var content: some View {
    band.content
      .environment(\.verdictBarIsShort, windowHeight > 0 && windowHeight < 36 * em)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Uncovers the band from its foot up while the bar rises. Its words and controls sit at their final
/// place from the first frame: sliding in, they'd lose a press on Explain.
private struct BandUncovering: ViewModifier {
  let shown: CGFloat

  func body(content: Content) -> some View {
    content.mask {
      Rectangle()
        .padding(.horizontal, -32)
        .scaleEffect(y: shown, anchor: .bottom)
    }
  }
}

/// One copy of the words, never one measured and another drawn: what they decide about themselves,
/// such as a verdict leaving its reason to Explain, must decide their height.
private struct ScrollsPast<Content: View>: View {
  var cap: CGFloat?
  var floor: CGFloat = 0
  @ViewBuilder let content: Content

  var body: some View {
    WordsHeight(cap: cap, floor: floor) {
      BandScroll {
        content
      }
    }
  }
}

private struct BandScroll<Content: View>: View {
  @ViewBuilder let content: Content

  @State private var hasMore = false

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

/// Offers its scroll no more than the words' own height, `cap` or the room it's given, so the scroll
/// never takes room its words leave empty, and never less than `floor` or their own height.
private struct WordsHeight: Layout {
  let cap: CGFloat?
  let floor: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let words = subviews.first else { return .zero }
    let whole = words.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil)).height
    let offered = min(whole, proposal.height ?? .infinity, cap ?? .infinity)
    let height = max(offered, min(floor, whole))
    let size = words.sizeThatFits(ProposedViewSize(width: proposal.width, height: height))
    return CGSize(width: size.width, height: height)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(
      at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: bounds.height))
  }
}

/// Offers its view no more than `cap` and keeps the view's own height under it, where a
/// `frame(maxHeight:)` would take the whole cap.
struct HeightCap: Layout {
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
  let shownNote: BarNote?
  let band: BarBand?
  let actions: Actions

  @Environment(\.isInSheet) private var isInSheet
  @Environment(\.isWideBar) private var isWide
  @Environment(\.isTaskScreen) private var isTask
  @Environment(\.isKeyboardShown) private var isKeyboardShown
  @Environment(\.stacksContent) private var isStacked
  @State private var columns: [ColumnMargins] = []
  @State private var hasMoreBelow = false
  @State private var paneHasMoreBelow = false

  private var column: ColumnMargins? { columns.count == 1 ? columns.first : nil }

  /// Over the keyboard at an accessibility text size, the bar's stacked lines and its note would
  /// leave the field being typed in no room: the bar keeps only its main action until the keyboard
  /// goes, which a scroll does.
  private var isTyping: Bool { isKeyboardShown && isStacked && !isInSheet && band == nil }
  private var note: BarNote? { isTyping ? nil : shownNote }

  /// A sheet can be exactly as tall as its words, so a note drawn over them would have no free
  /// room to sit in: it takes its own in the bar, and the sheet grows by it.
  private var noteIsInBar: Bool { band != nil || isInSheet }

  /// The bar stands on the page's own surface with no line, as main's does, until something
  /// scrolls under it: the line then says there's more. The bar draws it itself, since iOS draws no
  /// scroll edge in some sheets.
  private var hasHairline: Bool { hasMoreBelow || paneHasMoreBelow }

  /// A bar that only ever holds a note, with none now: the page ends as one without a bar does.
  private var isEmpty: Bool { Actions.self == EmptyView.self && note == nil && band == nil }

  func body(content: Content) -> some View {
    content
      .barNote(note, inBar: noteIsInBar, hairline: hasHairline) {
        $0.barNoteLines(isWide: isWide).barColumn(column, isTask: isTask, spansWideBar: isWide)
      }
      .onPreferenceChange(ColumnMarginsKey.self) { columns = $0 }
      .bottomSafeAreaBar {
        Group(subviews: actions) { buttons in
          // A bar whose buttons all hide takes no room unless it has a note.
          if !buttons.isEmpty || note != nil {
            VStack(spacing: 0) {
              if noteIsInBar, let note {
                note.barNoteLines(isWide: isWide)
                  .barColumn(column, isTask: isTask, spansWideBar: isWide)
                  .cappedBarNote()
                  .barNoteBackdrop(overVerdict: band != nil, hairline: hasHairline)
                  .background {
                    GeometryReader { room in
                      Color.clear.preference(key: BarNoteRoomKey.self, value: room.size.height)
                    }
                  }
              }

              bar
            }
          }
        }
        .bandArrival(band)
      }
      // A soft edge would fade the page above the bar's hairline, over the backing it ends at.
      .scrollEdgeEffectStyle(isEmpty ? .automatic : .hard, for: .bottom)
      .scrollEdgeEffectHidden(noteIsInBar || note != nil, for: .bottom)
      .modifier(MoreBelow { hasMoreBelow = $0 })
      .onPreferenceChange(BarMoreBelowKey.self) { paneHasMoreBelow = $0 }
  }

  private var bar: some View {
    VStack(spacing: 0) {
      if let band {
        BarBandView(band: band)
          .barColumn(column, isTask: isTask)
          .padding(.top, 16)
      }

      BarLines(spacing: 8, isWide: isWide, isFooter: isInSheet, quietLift: pageMargin) {
        actions
      }
      .buttonSizing(.flexible)
      .controlSize(.large)
      .layoutAnchor("bar")
      .environment(\.mainActionFillsRow, !isWide)
      .environment(\.barShowsOnlyMain, isTyping)
      .environment(\.mainActionMinWidth, isWide ? WideBar.mainActionMinWidth : nil)
      .frame(maxWidth: .infinity)
      .barColumn(column, isTask: isTask, spansWideBar: isWide)
      .padding(.top, pageMargin)
      .barFootRoom()
    }
    .keepsOffFold()
    .barBackdrop(hairline: note == nil && hasHairline, tone: band?.tone)
  }
}

/// Whether more of the page waits under its bar. It reads the page's first scroll view: a page with
/// two side by side under one bar marks the other with `reportsMoreBelow()`.
struct MoreBelow: ViewModifier {
  let report: (Bool) -> Void

  func body(content: Content) -> some View {
    content.onScrollGeometryChange(for: Bool.self) { scroll in
      // A list's container counts the room under the bar and a scroll view's doesn't; what's
      // visible counts it in both.
      scroll.visibleRect.maxY < scroll.contentSize.height + scroll.contentInsets.bottom - 1
    } action: { _, hasMore in
      report(hasMore)
    }
  }
}

extension View {
  /// A second scroll view under the page's bar, such as a pane beside the page's list: the bar draws
  /// its line while either has more below.
  func reportsMoreBelow() -> some View {
    modifier(MoreBelowReport())
  }
}

private struct MoreBelowReport: ViewModifier {
  @State private var hasMore = false

  func body(content: Content) -> some View {
    content
      .modifier(MoreBelow { hasMore = $0 })
      .preference(key: BarMoreBelowKey.self, value: hasMore)
  }
}

struct BarMoreBelowKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
  }
}

/// How much height a note the bar draws itself adds to it, for a sheet as tall as its words to grow
/// by.
struct BarNoteRoomKey: PreferenceKey {
  static let defaultValue: CGFloat = 0

  static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
    value = max(value, nextValue())
  }
}

extension View {
  /// A bar's note takes at most a quarter of the window and scrolls under a fade past it, so at the
  /// largest text the page over the bar keeps room for its work, and a band under it for its
  /// verdict's line and the action the note may name.
  func cappedBarNote() -> some View {
    modifier(CappedBarNote())
  }
}

private struct CappedBarNote: ViewModifier {
  @Environment(\.windowHeight) private var windowHeight

  func body(content: Content) -> some View {
    ScrollsPast(cap: windowHeight > 0 ? windowHeight / 4 : nil) {
      content
    }
    // Under that cap it keeps its height: a bar short of room shrinks its band, never its note.
    .fixedSize(horizontal: false, vertical: true)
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
  /// the note to the buttons on every bar. Over a verdict, the same room under it as above, before
  /// the verdict's line.
  func barNoteBackdrop(overVerdict: Bool = false, hairline: Bool = true) -> some View {
    padding(.top, 12)
      .padding(.bottom, overVerdict ? 12 : 4)
      .background {
        BarFill(hairline: hairline)
      }
  }
}

/// A bar's backing and its hairline.
private struct BarFill: View {
  var hairline: Bool
  var tone: VerdictTone?

  var body: some View {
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
      .ignoresSafeArea(.container, edges: .horizontal)
  }
}

extension View {
  func barBackdrop(hairline: Bool = true, tone: VerdictTone? = nil) -> some View {
    background {
      BarFill(hairline: hairline, tone: tone)
        .ignoresSafeArea(edges: .bottom)
    }
  }

  /// The note sits over the page at the bar and takes its room from the page's safe area, so the
  /// page's end and a caret it follows stay clear of it. Over a verdict the bar draws the note
  /// itself (`inBar`), above the verdict's line, so the verdict's band scrolls to leave it room and
  /// it never reaches over the page's top bar.
  func barNote(
    _ note: BarNote?,
    inBar: Bool = false,
    hairline: Bool,
    @ViewBuilder column: (BarNote) -> some View
  ) -> some View {
    safeAreaInset(edge: .bottom, spacing: 0) {
      if let note, !inBar {
        column(note)
          .cappedBarNote()
          .barNoteBackdrop(hairline: hairline)
      }
    }
    .announcesStatus(note?.politeLine)
  }

}

enum WideBar {
  static let mainActionMinWidth: CGFloat = 160
}

extension EnvironmentValues {
  /// Main's lg breakpoint, before the readable column narrows the bar. A single page of a
  /// spread and accessibility text keep the phone layout.
  var isWideBar: Bool { windowWidth >= 1024 && !isPaneSplit && !stacksContent }
}

extension View {
  func measuresWindow() -> some View {
    modifier(WindowReader())
  }
}

private struct WindowReader: ViewModifier {
  @State private var size = CGSize.zero
  @State private var homeIndicatorRoom: CGFloat = 0

  func body(content: Content) -> some View {
    content
      .environment(\.windowWidth, size.width)
      .environment(\.windowHeight, size.height)
      .environment(\.homeIndicatorRoom, homeIndicatorRoom)
      .onGeometryChange(for: CGSize.self, of: \.size) { size = $0 }
      .background {
        // Without the keyboard, which covers the home indicator's room rather than adding to it.
        Color.clear
          .onGeometryChange(for: CGFloat.self) {
            $0.safeAreaInsets.bottom
          } action: {
            homeIndicatorRoom = $0
          }
          .ignoresSafeArea(.keyboard)
      }
  }
}

extension View {
  /// The room under a bar's buttons: `room`, or the home indicator's where the bar rests on it and
  /// that's more, as main's bar takes the larger of its gutter and the screen's bottom inset. Over
  /// a tab bar or the keyboard, or at the foot of a sheet that floats, it's `room`.
  func barFootRoom(_ room: CGFloat = pageMargin) -> some View {
    modifier(BarFootRoom(room: room))
  }
}

private struct BarFootRoom: ViewModifier {
  let room: CGFloat

  @Environment(\.homeIndicatorRoom) private var homeIndicatorRoom
  @State private var roomBelow: CGFloat = 0

  private var restsOnHomeIndicator: Bool {
    roomBelow > 0 && abs(roomBelow - homeIndicatorRoom) < 1
  }

  func body(content: Content) -> some View {
    content
      .padding(.bottom, restsOnHomeIndicator ? max(room - roomBelow, 0) : room)
      .onGeometryChange(for: CGFloat.self) {
        $0.safeAreaInsets.bottom
      } action: {
        roomBelow = $0
      }
  }
}

extension EnvironmentValues {
  /// The window's width, as main's breakpoints read the viewport's.
  @Entry var windowWidth: CGFloat = 0
  /// The window's height, as main's `height` queries read the viewport's: never the page left above
  /// a bar, which a verdict's band shortens.
  @Entry var windowHeight: CGFloat = 0
  /// The window's bottom inset without the keyboard: the home indicator's room, or none on a screen
  /// without one.
  @Entry var homeIndicatorRoom: CGFloat = 0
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
    var isBusy = false
    var isQuiet = false
    let perform: () -> Void
  }

  private let heading: AttributedString?
  private let message: AttributedString
  /// A note drawn by its own view, which reads out its own changes.
  private var content: AnyView?
  private var isFigure = false
  let tone: Tone
  let action: Action?
  /// How a failure note is reported as it shows: nil for a limit or a refusal it explains.
  private let reports: ShownFailure?

  init(
    _ message: LocalizedStringResource, tone: Tone = .failure, action: Action? = nil,
    reports: ShownFailure? = .line
  ) {
    self.init(
      nil, AttributedString(localized: message), tone: tone, action: action, reports: reports)
  }

  /// For words already localized, such as a server's message.
  init(
    _ message: String, tone: Tone = .failure, action: Action? = nil,
    reports: ShownFailure? = .line
  ) {
    self.init(nil, AttributedString(message), tone: tone, action: action, reports: reports)
  }

  init(heading: LocalizedStringResource, _ message: LocalizedStringResource) {
    self.init(
      AttributedString(localized: heading), AttributedString(localized: message), tone: .status,
      action: nil, reports: nil)
  }

  /// A figure about what's picked, such as a mock's size: main's muted mono line, read as a status.
  init(figure: String) {
    self.init(nil, AttributedString(figure), tone: .status, action: nil, reports: nil)
    isFigure = true
  }

  /// A note that changes on its own, such as a wait following its run.
  init(@ViewBuilder content: () -> some View) {
    self.init(nil, AttributedString(), tone: .status, action: nil, reports: nil)
    self.content = AnyView(content())
  }

  private init(
    _ heading: AttributedString?, _ message: AttributedString, tone: Tone, action: Action?,
    reports: ShownFailure?
  ) {
    self.heading = heading
    self.message = message
    self.tone = tone
    self.action = action
    self.reports = reports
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

  /// At an accessibility size its action goes under its words, which would otherwise break inside
  /// a word beside it.
  private var line: some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 8) {
      switch tone {
      case .failure:
        FailureLine(message: message, reports: reports)
      case .status where isFigure:
        Text(message)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      case .status:
        Text(message)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: action?.isQuiet == true ? .infinity : nil, alignment: .leading)
      case .waiting:
        Text(message)
          .foregroundStyle(.destructiveText)
      }

      if let action {
        BusyButton(isBusy: action.isBusy, action: action.perform) {
          action.label
        }
        .buttonStyle(action.isQuiet ? .ghost.onEdge(.trailing) : .outline)
        .controlSize(.small)
      }
    }
  }
}

extension View {
  /// The bar lines up with the screen's one readable column, such as a list's 768pt one on iPad,
  /// so both its note and actions end where the rows do. A task's buttons and note on a wide bar
  /// take its corners instead, as main's do, while its verdict stays in the column.
  @ViewBuilder
  fileprivate func barColumn(_ column: ColumnMargins?, isTask: Bool, spansWideBar: Bool = false)
    -> some View
  {
    if let column {
      listMarginsPadding()
        .padding(.leading, column.leading)
        .padding(.trailing, column.trailing)
    } else if isTask, spansWideBar {
      scenePadding(.horizontal)
    } else if isTask {
      frame(maxWidth: 680)
        .frame(maxWidth: .infinity)
        .scenePadding(.horizontal)
    } else {
      // A page without a list, such as an empty state, keeps the page's column, where its list
      // would end.
      listMarginsPadding()
        .pageColumnFrame()
    }
  }

  /// Main's task column: at most 680pt wide, centered on the screen, inside the scene's margins.
  func taskColumn(alignment: Alignment = .center) -> some View {
    frame(maxWidth: 680, alignment: alignment)
      .frame(maxWidth: .infinity)
      .modifier(QuestionPageInsets())
  }
}

extension View {
  /// Its sides on the margins a list lays its rows in, where a bar's buttons start and end: words
  /// outside a list, such as a sheet's, line up with the bar under them.
  func listMarginsPadding() -> some View {
    modifier(ListMarginsPadding())
  }
}

private struct ListMarginsPadding: ViewModifier {
  @Environment(\.listRowGutter) private var rowGutter
  @Environment(\.listRowMargin) private var rowMargin
  @State private var margins: NSDirectionalEdgeInsets?

  func body(content: Content) -> some View {
    // The system asks for no margin beside iPhone Duo's side bar, where rows still keep theirs.
    content
      .padding(.leading, rowMargin ?? max(margins?.leading ?? 0, rowGutter))
      .padding(.trailing, rowMargin ?? max(margins?.trailing ?? 0, rowGutter))
      .background {
        if rowMargin == nil {
          ListMarginsReader { margins = $0 }
        }
      }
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
