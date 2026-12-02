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
  /// What's left ("2 left") or the day more comes back ("Tomorrow"), in a word or two.
  var when: Text?
  @ViewBuilder var action: Action

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 12) {
        lead
        Spacer(minLength: 0)
        trailing.fixedSize()
      }

      VStack(alignment: .leading, spacing: 8) {
        lead
        trailing.padding(.leading, 28)
      }
    }
    .frame(minHeight: 44)
    .accessibilityElement(children: .contain)
  }

  private var lead: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: mark)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .frame(width: 16)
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
      label.accessibilityLabel(said ?? label)
    } else if let said {
      said
    }
  }

  private var trailing: some View {
    HStack(spacing: 12) {
      if let allowance {
        AllowanceCells(allowance: allowance)
      }

      if let when {
        when
          .typeStyle(.data)
          .foregroundStyle(Color(.foreground))
          .accessibilityHidden(said != nil)
      }

      action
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
