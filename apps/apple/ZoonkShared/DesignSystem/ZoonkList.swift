import SwiftUI

/// Main's `ListGroup` as a page's `List`: flat rows with a hairline between them, as wide as the
/// column, and space rather than a line between sections. Where the width is regular it's the
/// page's one column (`pageColumn()`), in the middle as main's tablet column is; a pane is
/// narrower, so it keeps its own width. The page is the system background, which a plain list's
/// rows paint.
///
/// Rows are main's `ListRowContent` on a touch screen: 44pt high at least, their words 12pt in from
/// their edges, rather than a plain list's 52pt. A block (`listBlock()`: the page's header, a
/// readout, a panel) has no padding of its own, as on main, so the page's gap alone separates it
/// from what's around it, in its section or the next. A row sets the space above and below it with
/// `rowInsets(_:_:)`.
/// The space between a page's blocks: main's `Page` gap (`gap-7`). Sections are blocks, so it's the
/// space between a list's sections too.
let listSectionGap: CGFloat = 28

/// A detail page's (`detailLayout()`): main's `DetailLayout` gap (`gap-8`).
let detailSectionGap: CGFloat = 32

/// A row's padding above and below its words, as main's rows have on a touch screen.
let rowPadding: CGFloat = 12

/// A section's title sits this far above its first row: main's `PageSection` gap (`gap-3`).
private let sectionTitleGap: CGFloat = 12

/// The height of a row that isn't a block: main's 44pt touch row.
let minimumRowHeight: CGFloat = 44

struct ZoonkList<Content: View>: View {
  @ViewBuilder let content: Content

  @Environment(\.listRowGutter) private var rowMargin
  @Environment(\.isInSheet) private var isInSheet
  @Environment(\.pageGap) private var pageGap

  var body: some View {
    ScrollViewReader { scroll in
      Group(sections: content) { sections in
        list(sections)
      }
      .environment(\.listScroll, scroll)
    }
    .scrollContentBackground(isInSheet ? .hidden : .automatic)
    // A pushed list paints the elevated system color over the sheet's presentation background.
    .background {
      if isInSheet {
        Color(.background).ignoresSafeArea()
      }
    }
    .listStyle(.plain)
    .contentMargins(.top, isInSheet ? 0 : nil, for: .scrollContent)
    // Section titles are rows, so a header holds only a title for VoiceOver, which takes no room.
    .environment(\.defaultMinListHeaderHeight, 0)
    // Rows keep main's height themselves, so a block under it isn't padded out to it.
    .environment(\.defaultMinListRowHeight, 0)
    .keepsTypingInView()
    .ignoresStaleKeyboard()
    .pageColumn()
    .headsPage()
  }

  private func list(_ sections: SectionCollection) -> some View {
    let margin = rowMargin
    // After a resize UIKit lays the separators of retained cells out from its 8pt margin,
    // even with wider row insets. Keep the rest inside the row so its guides move with its text.
    let cellInset: CGFloat = 8
    // A section that draws nothing, rows or a title, takes no room, as main's empty block takes none.
    let drawn = sections.filter { section in
      let spokenOnly = section.header.first?.containerValues.spokenHeadingOnly == true
      return !section.content.isEmpty || !section.footer.isEmpty
        || (!section.header.isEmpty && !spokenOnly)
    }
    return List {
      // A row as wide as the list's column, so its hairline ends where the column does even when
      // its words are short.
      ForEach(drawn) { section in
        let spokenOnly = section.header.first?.containerValues.spokenHeadingOnly == true
        let opensList = section.id == drawn.first?.id
        let opensSheet = isInSheet && opensList
        let separatorEdges = section.containerValues.sectionSeparatorEdges

        Section {
          // A plain list pins its header. Keep the title in the scrollable rows, with any
          // actions in the title responding independently of the rest of the row.
          if !section.header.isEmpty && !spokenOnly {
            VStack(alignment: .leading, spacing: 0) {
              section.header
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .buttonStyle(.borderless)
            .layoutSectionText()
            .listRowInsets(
              EdgeInsets(
                top: opensSheet ? 32 : opensList ? 10 : 0, leading: margin,
                bottom: sectionTitleGap, trailing: margin)
            )
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
          }

          ForEach(subviews: section.content) { row in
            let values = row.containerValues
            let isFirst = row.id == section.content.first?.id
            let isLast = row.id == section.content.last?.id
            let followsTitle = isInSheet && !section.header.isEmpty && isFirst
            let padding = values.isListBlock ? 0 : rowPadding
            let topInset =
              values.rowTopInset
              ?? (followsTitle
                ? 4
                : values.isListBlock && !isFirst
                  ? pageGap
                  : values.isListBlock && opensList && section.header.isEmpty
                    ? rowPadding : padding)
            let bottomInset =
              values.rowBottomInset ?? (values.isListBlock && !isLast ? pageGap : padding)

            row
              .frame(
                minHeight: values.isListBlock
                  ? nil : max(0, minimumRowHeight - topInset - bottomInset)
              )
              .background {
                #if DEBUG
                  if LayoutCapture.isOn {
                    LayoutListCellProbe(margin: margin)
                  }
                #endif
              }
              .frame(maxWidth: .infinity, alignment: .leading)
              .overlay(alignment: .top) {
                if separatorEdges.contains(.top), row.id == section.content.first?.id {
                  RowDivider().offset(y: -topInset)
                }
              }
              .overlay(alignment: .bottom) {
                if separatorEdges.contains(.bottom), row.id == section.content.last?.id {
                  RowDivider().offset(y: bottomInset)
                }
              }
              // One call for every edge: a row whose content is a button drops the edges that
              // separate calls set, and its words then sit 8pt in from the column's.
              .listRowInsets(
                EdgeInsets(
                  top: topInset, leading: cellInset, bottom: bottomInset, trailing: cellInset)
              )
              // The list's surface is the row's, so no row bands cross a sheet.
              .listRowBackground(Color.clear)
              .modifier(RowSeparators())
              .alignmentGuide(.listRowSeparatorLeading) { $0[explicit: .rowSeparatorStart] ?? 0 }
              .alignmentGuide(.listRowSeparatorTrailing) { $0.width }
              .padding(.horizontal, margin - cellInset)
              .rowLabelColumn()
          }

          // A plain list places its footer at the system's margin, off the rows' column, and pins
          // it as it does a header: the footer is the section's last row instead.
          if !section.footer.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
              section.footer
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .listRowInsets(EdgeInsets(top: 8, leading: margin, bottom: 8, trailing: margin))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
          }
        } header: {
          if spokenOnly {
            // Heard, not seen: no padding of its own either.
            section.header
              .listRowInsets(EdgeInsets())
          }
        }
        .sectionTraits(section.containerValues, gap: pageGap)
      }
    }
  }
}

// SwiftUI keeps a row's own separator settings over the list's. Tint the top edge with them so
// hiding the bottom edge before a footer still wins.
struct RowSeparators: ViewModifier {
  @Environment(\.colorSchemeContrast) private var contrast
  var hidden: VerticalEdge.Set = []

  func body(content: Content) -> some View {
    content
      .listRowSeparator(.hidden, edges: hidden)
      .listRowSeparatorTint(contrast == .increased ? Color.border : nil, edges: .top)
  }
}

/// What a section sets on itself, kept for the section `ZoonkList` builds again from its rows, which
/// the system's `listSection…` modifiers on the original section never reach.
private struct SectionMargins {
  let edges: Edge.Set
  let length: CGFloat?
}

extension ContainerValues {
  @Entry var spokenHeadingOnly = false
  @Entry fileprivate var isListBlock = false
  @Entry fileprivate var sectionSpacing: ListSectionSpacing?
  @Entry fileprivate var sectionMargins: SectionMargins?
  @Entry fileprivate var sectionSeparatorEdges: VerticalEdge.Set = []
  @Entry fileprivate var rowTopInset: CGFloat?
  @Entry fileprivate var rowBottomInset: CGFloat?
}

extension View {
  /// `listSectionSpacing(_:)` for a section of a `ZoonkList`. The list gives half of it above the
  /// section and half below, so the room between two sections is the mean of theirs.
  func sectionSpacing(_ spacing: ListSectionSpacing) -> some View {
    containerValue(\.sectionSpacing, spacing)
  }

  func sectionSpacing(_ spacing: CGFloat) -> some View {
    sectionSpacing(.custom(spacing))
  }

  /// `listSectionMargins(_:_:)` for a section of a `ZoonkList`.
  func sectionMargins(_ edges: Edge.Set = .all, _ length: CGFloat?) -> some View {
    containerValue(\.sectionMargins, SectionMargins(edges: edges, length: length))
  }

  /// A hairline above or below a section of a `ZoonkList`, whose sections otherwise draw none. The
  /// list draws it: the system's section separator ends at its own margin, not the column's.
  func sectionSeparator(_ edges: VerticalEdge.Set) -> some View {
    containerValue(\.sectionSeparatorEdges, edges)
  }

  /// A detail page, as main's `DetailLayout`: a chapter, a subject, a unit, a collection. Its
  /// blocks sit main's detail gap apart rather than a page's.
  func detailLayout() -> some View {
    environment(\.pageGap, detailSectionGap)
  }

  /// A block in a `ZoonkList` rather than a row: the page's header, a readout, a panel. It has no
  /// padding of its own, so the page's gap alone separates it from what's around it, as on main.
  func listBlock() -> some View {
    containerValue(\.isListBlock, true)
  }

  /// `listRowInsets(_:_:)` for a row of a `ZoonkList`, above or below it. The list keeps the
  /// row's sides on the column's.
  @ViewBuilder
  func rowInsets(_ edges: VerticalEdge.Set, _ length: CGFloat) -> some View {
    if edges == .all {
      containerValue(\.rowTopInset, length).containerValue(\.rowBottomInset, length)
    } else if edges == .top {
      containerValue(\.rowTopInset, length)
    } else {
      containerValue(\.rowBottomInset, length)
    }
  }

  fileprivate func sectionTraits(_ values: ContainerValues, gap: CGFloat) -> some View {
    self
      .listSectionSeparator(.hidden)
      .listSectionSpacing(values.sectionSpacing ?? .custom(gap))
      .listSectionMargins(values.sectionMargins?.edges ?? [], values.sectionMargins?.length)
  }
}

extension View {
  /// The one column every page keeps where the width is regular: main's tablet column, 768pt in
  /// the middle of the room. A sheet is a column already, so what's in one fills it
  /// (`sheetColumn()`).
  func pageColumn() -> some View {
    modifier(PageColumn())
  }

  /// For a sheet's root: its pages fill the sheet's width, less its margins, instead of keeping the
  /// page's column inside a sheet wider than it.
  func sheetColumn() -> some View {
    environment(\.pageColumnFillsRoom, true)
  }

  /// As wide as the page's column, for what lines up with a page from outside a list, such as the
  /// bar under a page's empty state.
  func pageColumnFrame() -> some View {
    modifier(PageColumnFrame())
  }
}

extension HorizontalAlignment {
  private enum RowSeparatorStart: AlignmentID {
    static func defaultValue(in context: ViewDimensions) -> CGFloat { 0 }
  }

  /// Where a `ZoonkList` row's hairline starts, when not at the column's edge: a fold's rows start
  /// theirs where their content does, as main's `nested-rows` do.
  static let rowSeparatorStart = HorizontalAlignment(RowSeparatorStart.self)
}

extension EnvironmentValues {
  /// Scrolls the `ZoonkList` a row is in, by the row's `id`. Its visible room is what the keyboard
  /// and a bottom bar over it leave.
  @Entry var listScroll: ScrollViewProxy?
  @Entry fileprivate var pageColumnFillsRoom = false
  /// Inside a sheet (`zoonkSheet()`).
  @Entry var isInSheet = false
  /// The space between a list's blocks: a page's, or a detail page's (`detailLayout()`).
  @Entry var pageGap = listSectionGap
  /// Rows drawn on a path's rail: no hairline crosses the line, so a fold or a current row keeps
  /// them hidden too.
  @Entry var hidesRowSeparators = false
  /// How far folds moved a row's content in from its column's edge, so the current row's band
  /// still spans the column.
  @Entry var rowIndent: CGFloat = 0
}

private struct PageColumn: ViewModifier {
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(\.pageColumnFillsRoom) private var fillsRoom

  func body(content: Content) -> some View {
    content.readableColumn(pageColumnWidth(horizontalSizeClass, fillsRoom: fillsRoom))
  }
}

private struct PageColumnFrame: ViewModifier {
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(\.pageColumnFillsRoom) private var fillsRoom

  func body(content: Content) -> some View {
    content
      .frame(maxWidth: pageColumnWidth(horizontalSizeClass, fillsRoom: fillsRoom))
      .frame(maxWidth: .infinity)
  }
}

private func pageColumnWidth(_ sizeClass: UserInterfaceSizeClass?, fillsRoom: Bool) -> CGFloat {
  sizeClass == .regular && !fillsRoom ? 768 : .infinity
}

extension View {
  /// The learner's row, as main's `aria-current`: `muted` behind it, 10pt past the column's edges
  /// at every margin, a row a fold indents included.
  func currentRow(_ isCurrent: Bool = true, keepsSeparators: Bool = false, fill: Color = .muted)
    -> some View
  {
    modifier(CurrentRow(isCurrent: isCurrent, keepsSeparators: keepsSeparators, fill: fill))
  }

  /// The learner's pick among a few choices, as main's `ChoiceRows`: the pick's fill where the current
  /// row's highlight would be, with the row's own mark. For `ZoonkList`'s rows.
  func pickedRow(_ isPicked: Bool) -> some View {
    // Behind the row's content rather than in `listRowBackground`, which keeps the colors it first
    // drew in: a row picked before a switch to dark mode stayed near-white under white text.
    frame(maxWidth: .infinity, alignment: .leading)
      .background {
        if isPicked {
          RowHighlight(fill: .selectedTint)
        }
      }
      .modifier(HidesSeparators(isHidden: isPicked))
  }
}

/// The current or picked row's fill, 10pt past its content, a row's own `DividedRows` padding
/// (`paddedAsDividedRow()`) left out.
private struct RowHighlight: View {
  let fill: Color
  var leadingIndent = 0.0

  @Environment(\.dividedRowPadding) private var dividedRowPadding

  var body: some View {
    RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
      .fill(fill)
      .padding(.vertical, dividedRowPadding)
      .padding(-10)
      .padding(.leading, -leadingIndent)
  }
}

private struct CurrentRow: ViewModifier {
  let isCurrent: Bool
  let keepsSeparators: Bool
  let fill: Color

  @Environment(\.rowIndent) private var rowIndent
  @Environment(\.hidesRowSeparators) private var hidesRowSeparators

  func body(content: Content) -> some View {
    let hidesCurrentSeparators = isCurrent && !keepsSeparators

    content
      .layoutCurrentRow(isCurrent)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background {
        if isCurrent {
          RowHighlight(fill: fill, leadingIndent: rowIndent)
        }
      }
      .modifier(RowSeparators(hidden: hidesCurrentSeparators || hidesRowSeparators ? .all : []))
      .containerValue(\.hidesSeparatorsAround, hidesCurrentSeparators)
  }
}

/// SwiftUI hides a row's hairlines as soon as it's asked, but leaves them hidden while the row stays
/// on screen when asked to show them again (iOS 27.2), which a list where picking doesn't move on
/// shows. The row that stops hiding them is drawn anew, which draws its hairlines and its
/// neighbor's; the row just picked keeps its identity, so VoiceOver stays on it.
private struct HidesSeparators: ViewModifier {
  let isHidden: Bool

  @State private var redraws = 0

  func body(content: Content) -> some View {
    content
      .modifier(RowSeparators(hidden: isHidden ? .all : []))
      .id(redraws)
      .containerValue(\.hidesSeparatorsAround, isHidden)
      .onChange(of: isHidden) { wasHidden, _ in
        if wasHidden {
          redraws += 1
        }
      }
  }
}
