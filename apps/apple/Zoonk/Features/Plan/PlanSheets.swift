import SwiftUI

/// The sheets a plan's rows open. The screen presents them from above its `PaneSplit`: folding
/// iPhone Duo recreates the panes, and a sheet presented from a row in one closes with it.
enum PlanSheet: Identifiable, Hashable {
  case standing
  case examDate
  /// `lessons` says what its row says: about how many lessons it holds.
  case farTopic(skillId: String, title: String, lessons: Int)
  case certificate(code: String)
  case suggestion(PlanSlotItem)
  /// A locked unit call's gate.
  case callGate

  var id: Self { self }

  var isSuggestion: Bool {
    if case .suggestion = self { true } else { false }
  }
}

extension View {
  func planSheets(
    _ sheet: Binding<PlanSheet?>, context: PlanContext,
    slotAnswer: Binding<PlanSlotAnswer?>
  ) -> some View {
    modifier(
      PlanSheets(sheet: sheet, slotAnswer: slotAnswer, context: context))
  }
}

private struct PlanSheets: ViewModifier {
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var store
  @State private var then: Then?

  @Binding var sheet: PlanSheet?
  @Binding var slotAnswer: PlanSlotAnswer?
  let context: PlanContext

  private enum Then {
    case adjust(AdjustPlanSheet.Section)
    case showClaim(PlanClaim)
    case open(AppRoute)
    case subscribe
  }

  func body(content: Content) -> some View {
    content
      .sheet(item: $sheet, onDismiss: doThen) { sheet in
        Group {
          switch sheet {
          case .standing:
            NavigationStack {
              if context.goal.kind == .language,
                let language = store.languageStanding(goalId: context.goal.id).value
              {
                LanguageLevelSheet(
                  standing: language, assessment: context.plan.placementTest?.languageResult,
                  testRow: PlanTestRow(goalId: context.goal.id, plan: context.plan))
              } else {
                PlanStandingSheet(context: context)
              }
            }
            .presentationDetents([.medium, .large])
          case .examDate:
            if let examDate = context.plan.examDate {
              ExamDateSheet(
                goalId: context.goal.id, plan: context.plan, examDate: examDate, store: store)
            }
          case .farTopic(let skillId, let title, let lessons):
            FarTopicSheet(
              goal: context.goal, skillId: skillId, title: title,
              line: planNotReadyLine(lessons: lessons))
          case .certificate(let code):
            CertificateSheet(code: code)
          case .suggestion(let item):
            SuggestionSheet {
              PlanSuggestionSection(context: handingOff, answer: $slotAnswer, sheetItem: item)
            }
          case .callGate:
            PlanCallGateSheet()
          }
        }
        .environment(
          \.planSheetOpen,
          PlanSheetOpen { route in
            then = .open(route)
            self.sheet = nil
          } subscribe: {
            then = .subscribe
            self.sheet = nil
          }
        )
        .zoonkSheet()
      }
  }

  /// The plan's editor and a certificate's moment are presented by the screen too, so the
  /// suggestion closes before either opens.
  private var handingOff: PlanContext {
    var context = context
    context.adjust = { section in
      then = .adjust(section)
      sheet = nil
    }
    context.showClaim = { claim in
      then = .showClaim(claim)
      sheet = nil
    }
    return context
  }

  private func doThen() {
    switch then {
    case .adjust(let section): context.adjust(section)
    case .showClaim(let claim): context.showClaim(claim)
    case .open(let route): router.open(route)
    case .subscribe: router.present(.subscription)
    case nil: break
    }

    then = nil
  }
}
