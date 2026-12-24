import SwiftUI

/// Main's `LimitRow`: a limit as one row, where the thing it limits is started. Its mark, what's
/// limited, the allowance as cells, what's left or the day more comes back, and at most one small
/// action. `said` is the whole fact as a sentence: VoiceOver hears it in place of the drawn parts,
/// and without a `label` it is the row's words.
struct LimitRow<Action: View>: View {
  /// A lock unless the row says another, such as the paperclip for uploads.
  var mark = "lock"
  /// What's limited, in a word or two.
  var label: Text?
  var said: Text?
  var allowance: Allowance?
  /// What's left ("2 left") or when more comes back ("Back tomorrow"), in a few words.
  var when: Text?
  @ViewBuilder var action: Action

  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 12) {
        lead
        Spacer(minLength: 0)
        trailing(stacked: false).fixedSize()
      }
      .layoutRow(.listGroup)

      VStack(alignment: .leading, spacing: 8) {
        lead
        trailing(stacked: true).padding(.leading, markWidth + MarkColumnMetrics.gap)
      }
      .layoutStacks(true)
      .layoutRow(.listGroup)
    }
    .frame(minHeight: 44)
    .accessibilityElement(children: .contain)
  }

  private var lead: some View {
    HStack(spacing: MarkColumnMetrics.gap) {
      RowSymbol(mark)
        .foregroundStyle(.mutedForeground)
        .frame(width: markWidth)
        .layoutPart(.mark, words: false)
        .accessibilityHidden(true)

      words
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  @ViewBuilder
  private var words: some View {
    if let label {
      label.layoutPart(.label, text: label).accessibilityLabel(said ?? label)
    } else if let said {
      said.layoutPart(.label, text: said)
    }
  }

  @ViewBuilder
  private func trailing(stacked: Bool) -> some View {
    if stacked {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 12) { trailingParts(stacked: true) }
        VStack(alignment: .leading, spacing: 8) { trailingParts(stacked: true) }
      }
    } else {
      HStack(spacing: 12) { trailingParts(stacked: false) }
    }
  }

  @ViewBuilder
  private func trailingParts(stacked: Bool) -> some View {
    if let allowance {
      AllowanceCells(allowance: allowance)
    }

    if let when {
      when
        .layoutPart(.value, text: when)
        .typeStyle(.data)
        .foregroundStyle(Color(.foreground))
        .accessibilityHidden(said != nil)
    }

    if stacked {
      action
    } else {
      action.layoutPart(.end, words: false)
    }
  }
}

extension LimitRow where Action == EmptyView {
  init(
    mark: String = "lock", label: Text? = nil, said: Text? = nil, allowance: Allowance? = nil,
    when: Text? = nil
  ) {
    self.init(mark: mark, label: label, said: said, allowance: allowance, when: when) {
      EmptyView()
    }
  }
}
