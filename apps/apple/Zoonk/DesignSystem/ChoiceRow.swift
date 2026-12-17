import SwiftUI

/// Main's `ChoiceList` row, or its `CheckList` row where several can be picked: one of a few choices
/// to pick. Its words, then its `ChoiceMark`, the picked row on the pick's tint, so the rows read as
/// choices before any is picked. What a pick leads to is the screen's action, in its bar. For
/// `ZoonkList`'s rows and `DividedRows`.
extension EnvironmentValues {
  /// Told when the learner presses or types one of a question's answers, so a screen whose bar
  /// changes once they start answering, such as setup's over a ready lesson 1, can follow.
  @Entry var touchesAnswer: AnswerTouches?
}

struct AnswerTouches {
  let touched: () -> Void

  func callAsFunction() { touched() }
}

struct ChoiceRow<Words: View>: View {
  var picks: ChoiceMark.Kind = .one
  let isPicked: Bool
  /// A choice the learner can't pick yet shows a lock where its ring would be.
  var isLocked = false
  /// A choice that can't be picked now, such as one past its list's limit, dims, as main's
  /// `CheckList` rows do.
  var canPick = true
  /// On a card of its own (`CardRowStyle`), as main's plan Focus areas are.
  var isCard = false
  let action: () -> Void
  @ViewBuilder let words: Words

  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.touchesAnswer) private var touchesAnswer

  var body: some View {
    let button = Button {
      touchesAnswer?()
      action()
    } label: {
      ChoiceRowLabel(picks: picks, isPicked: isPicked, isLocked: isLocked) {
        words
      }
      .opacity(dims && !isCard ? 0.5 : 1)
      .paddedAsDividedRow()
    }
    .disabled(isLocked || !canPick)
    .choiceTraits(picks, isPicked: isPicked)

    if isCard {
      button
        .buttonStyle(CardRowStyle(isPicked: isPicked))
        .cardRowInList()
    } else {
      button
        .pickedRow(isPicked)
        .padsItselfAsDividedRow()
    }
  }

  /// Main's `CheckList` also dims every row while its list can't change, as while it saves; a
  /// `ChoiceList` keeps its pick standing out.
  private var dims: Bool {
    !canPick || (picks == .several && !isEnabled)
  }
}

extension ChoiceRow where Words == ChoiceWords {
  init(
    _ title: Text, detail: Text? = nil, picks: ChoiceMark.Kind = .one, isPicked: Bool,
    canPick: Bool = true, action: @escaping () -> Void
  ) {
    self.init(picks: picks, isPicked: isPicked, canPick: canPick, action: action) {
      ChoiceWords(title: title, detail: detail)
    }
  }
}

/// A choice row's label, for a row whose button is its own, such as one that shows it's saving.
struct ChoiceRowLabel<Words: View>: View {
  var picks: ChoiceMark.Kind = .one
  let isPicked: Bool
  var isLocked = false
  @ViewBuilder let words: Words

  var body: some View {
    HStack(spacing: 12) {
      words
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)

      Group {
        if isLocked {
          Image(systemName: "lock")
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
        } else {
          ChoiceMark(kind: picks, isPicked: isPicked)
        }
      }
      .layoutPart(.end)
    }
    .contentShape(.rect)
    .layoutRow(.choiceList)
  }
}

/// A choice's name over a line or two about it.
struct ChoiceWords: View {
  let title: Text
  var detail: Text?
  /// A second line under its detail, such as why the choice can't be taken now.
  var note: Text?

  static let titleStyle = TypeStyle.rowTitle

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      title
        .layoutPart(.label, text: title)
        .typeStyle(Self.titleStyle)
        .foregroundStyle(Color(.foreground))

      if let detail {
        detail
          .layoutPart(.note, text: detail)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }

      if let note {
        note
          .layoutPart(.note, text: note)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}
