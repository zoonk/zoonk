import SwiftUI

/// A suggestion's card: its title, at most one line under it, what it holds, then its
/// buttons in one row, ordered by `SuggestionActions`. In the suggestion's sheet its buttons are the
/// sheet's bottom bar.
struct PlanSlotCard<Content: View, Actions: View>: View {
  @Environment(\.isInSuggestionSheet) private var isInSheet
  @Environment(\.suggestionSheetNote) private var sheetNote

  let title: Text
  let description: Text?
  let content: Content
  let actions: Actions

  init(
    title: Text, description: Text?,
    @ViewBuilder content: () -> Content, @ViewBuilder actions: () -> Actions
  ) {
    self.title = title
    self.description = description
    self.content = content()
    self.actions = actions()
  }

  var body: some View {
    if isInSheet {
      SuggestionSheetBody(note: sheetNote) {
        words
      } actions: {
        Group {
          actions
        }
        .buttonStyle(.outline)
      }
    } else {
      VStack(alignment: .leading, spacing: 8) {
        words

        ButtonRow(wraps: true, fills: true) {
          actions
        }
        .buttonStyle(.outline)
      }
    }
  }

  @ViewBuilder private var words: some View {
    SuggestionHeader(title)

    if let description {
      SuggestionDescription(description)
    }

    content
  }
}

extension PlanSlotCard where Content == EmptyView {
  init(
    title: Text, description: Text?,
    @ViewBuilder actions: () -> Actions
  ) {
    self.init(title: title, description: description) {
      EmptyView()
    } actions: {
      actions()
    }
  }
}

extension PlanContext {
  /// What `item`'s card asks for (its certificate claim, the next level), kept
  /// for the opening shown now.
  func slotCheck(_ item: PlanSlotItem, request: PlanSlotChecks.Request) -> PlanSlotCheck {
    slotChecks.check(item, request: request, goalId: goal.id, opening: slotOpening?())
  }
}

/// What the Plan's suggestions asked for and what they found, kept by the Plan above its panes: a
/// card is drawn again as the Plan splits into panes or joins them, and its check goes on and shows
/// there, or in the sheet the line opens. Each belongs to an opening of its suggestion
/// (`SuggestionOpening`); the Plan calls `leave()` whenever the opening changes, whatever changed
/// it, and as it closes. What an opening asked for lands only while it's still the one shown
/// (`PlanSlotCheck.land`), and the next opening starts clean.
@MainActor
@Observable
final class PlanSlotChecks {
  enum Request: Hashable {
    case claim
    case nextLevel
  }

  private struct Key: Hashable {
    let visit: Int
    let goalId: String
    let item: PlanSlotItem
    let request: Request
  }

  private struct Kept {
    let opening: SuggestionOpening?
    let check: PlanSlotCheck
  }

  private var visit = 0
  @ObservationIgnored private var checks: [Key: Kept] = [:]

  func check(
    _ item: PlanSlotItem, request: Request, goalId: String, opening: SuggestionOpening? = nil
  ) -> PlanSlotCheck {
    let key = Key(visit: visit, goalId: goalId, item: item, request: request)
    if let kept = checks[key], kept.opening == opening { return kept.check }
    checks[key]?.check.leave()
    let check = PlanSlotCheck()
    checks[key] = Kept(opening: opening, check: check)
    return check
  }

  /// A newly drawn suggestion can act before the old opening's onChange runs.
  func leave(except opening: SuggestionOpening? = nil) {
    if opening == nil { visit += 1 }
    for (key, kept) in checks where opening == nil || kept.opening != opening {
      kept.check.leave()
      checks[key] = nil
    }
  }
}

@MainActor
@Observable
final class PlanSlotCheck {
  var isWorking = false
  var failed = false
  @ObservationIgnored private let tasks = ScreenTasks()
  @ObservationIgnored private var isShown = true

  fileprivate init() {}

  func run(_ work: @escaping @MainActor () async -> Void) {
    tasks.run(work)
  }

  /// What an answer does outside its card (opening what a claim earned), only while
  /// the opening that asked is still the one shown.
  func land(_ effect: () -> Void) {
    if isShown {
      effect()
    }
  }

  fileprivate func leave() {
    isShown = false
    tasks.cancel()
    isWorking = false
  }
}
