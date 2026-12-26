import SwiftUI

/// Every `DisclosureGroup` ends its label with the app's fold `DisclosureChevron`, down and turned
/// up while open, where the system's points forward in the ink tint, heavier than a `RowLink`'s.
/// What it opens follows indented, as the system's does; in a list, as rows of their own, whose
/// hairlines start at the indent under a row with a mark.
struct FoldDisclosureGroupStyle: DisclosureGroupStyle {
  var opensUnderLabel = false
  /// What it opens keeps the row's edge, its marks on the path's rail under the row's own.
  var opensOnRail = false
  /// The fold is a list of its own under the rows above it, its row and what it opens one entry
  /// in it: no hairline joins its row to the rows above or to its own.
  var startsList = false
  /// What it opens starts this far in, its hairlines from there, under a full-width hairline.
  var indent: CGFloat?

  func makeBody(configuration: Configuration) -> some View {
    Fold(
      configuration: configuration, opensUnderLabel: opensUnderLabel, opensOnRail: opensOnRail,
      startsList: startsList, fixedIndent: indent)
  }
}

extension DisclosureGroupStyle where Self == FoldDisclosureGroupStyle {
  static var fold: Self { Self() }

  /// Main's path: a stage's chapters put their marks on the rail through the stage's node.
  static var foldOnRail: Self { Self(opensOnRail: true) }

  /// For a row with a mark whose fold opens under its words, as the speaking paper's task rows do.
  static var foldUnderLabel: Self { Self(opensUnderLabel: true) }

  /// For a row with a mark that holds rows with marks, as a list of its own under the rows above, as
  /// main's lessons outside the plan fold under the plan's: what it opens starts its marks where the
  /// row's words start.
  static var foldUnderLabelStartingList: Self { Self(opensUnderLabel: true, startsList: true) }

  /// Main's path: a stage's rows sit under its title, past the stage's tile, so their marks line
  /// up with the stage's name.
  static var foldPath: Self { Self(indent: 36) }

  /// Main's `nested-rows` under a stage with no mark: its rows sit one level in from its name.
  static var foldNested: Self { Self(indent: MarkColumnMetrics.width + MarkColumnMetrics.gap) }
}

private struct Fold: View {
  let configuration: DisclosureGroupStyleConfiguration
  let opensUnderLabel: Bool
  let opensOnRail: Bool
  let startsList: Bool
  let fixedIndent: CGFloat?

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.rowIndent) private var rowIndent
  @Environment(\.stacksContent) private var stacksContent
  @Environment(\.hidesRowSeparators) private var hidesRowSeparators
  @ScaledMetric private var indent = 20
  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width
  @State private var nest = UUID()

  private var contentIndent: CGFloat {
    if let fixedIndent {
      return fixedIndent
    }

    if opensOnRail {
      return 0
    }

    if opensUnderLabel {
      return stacksContent ? 0 : markWidth + MarkColumnMetrics.gap
    }

    return indent
  }

  var body: some View {
    Button {
      withAnimation(reduceMotion ? nil : .default) {
        configuration.isExpanded.toggle()
      }
    } label: {
      HStack(spacing: 12) {
        configuration.label
          .environment(\.rowHasChevron, true)
          .frame(maxWidth: .infinity, alignment: .leading)

        DisclosureChevron(foldIsOpen: configuration.isExpanded)
      }
      .paddedAsDividedRow()
    }
    .padsItselfAsDividedRow()
    .accessibilityValue(
      configuration.isExpanded
        ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
        : Text("Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed")
    )
    .modifier(RowSeparators(hidden: startsList || hidesRowSeparators ? .all : []))

    if configuration.isExpanded {
      // A style's content gets the system's style back, so a fold inside one keeps this one. Set
      // before its rows are split, which keep the environment they were made in.
      let content = configuration.content
        .disclosureGroupStyle(.fold)
        .environment(\.rowIndent, rowIndent + contentIndent)
        .layoutNest(nest)

      if fixedIndent != nil {
        // Its rows' hairlines start at the indent, and the last one's spans the column, closing
        // the fold as main's does.
        Group(subviews: content) { rows in
          ForEach(rows) { row in
            opened(row, separatorStart: row.id == rows.last?.id ? 0 : contentIndent)
          }
        }
      } else {
        opened(content, separatorStart: opensUnderLabel ? contentIndent : 0)
      }
    }
  }

  /// What it opens, moved in to its indent, each row's hairline from `separatorStart` unless the
  /// row sets its own.
  private func opened(_ content: some View, separatorStart: CGFloat) -> some View {
    content
      .padding(.leading, contentIndent)
      .alignmentGuide(.rowSeparatorStart) { $0[explicit: .rowSeparatorStart] ?? separatorStart }
  }
}
