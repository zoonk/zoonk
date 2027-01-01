import SwiftUI

/// The sheets a plan's rows open. The screen presents them from above its `PaneSplit`: folding
/// iPhone Duo recreates the panes, and a sheet presented from a row in one closes with it.
enum PlanSheet: Identifiable, Hashable {
  case week(StudiedWeek)
  case chapters
  case skipped
  case standing(Double)
  case examDate
  /// `lessons` says what its row says: about how many lessons it holds.
  case farTopic(skillId: String, title: String, lessons: Int)
  case certificate(code: String)
  case choice(GoalPlan.ExamChoice)

  var id: Self { self }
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
    case open(AppLink)
    case subscribe
  }

  func body(content: Content) -> some View {
    content
      .presentsSheet(item: $sheet, onDismiss: doThen) { sheet in
        Group {
          switch sheet {
          case .week(let week):
            LearnWeekSheet(goalID: context.goal.id, week: week) {
              then = .open(.route(.collection))
              self.sheet = nil
            }
          case .chapters:
            DetailsSheet(title: Text(context.chaptersTitle)) {
              if context.goal.kind == .language,
                let alphabet = store.languageUnits(goalId: context.goal.id).value?.alphabet
              {
                PlanAlphabetRow(
                  alphabet: alphabet, goalId: context.goal.id, skip: context.alphabetSkip)
              }
              ForEach(context.plan.wholeChapters) { chapter in
                PlanChapterRow(context: context, chapter: chapter)
              }
            }
          case .skipped:
            PlanSkippedSheet(context: context)
          case .standing(let progress):
            if context.goal.kind == .language,
              let language = store.languageStanding(goalId: context.goal.id).value
            {
              LanguageLevelSheet(
                standing: language, assessment: context.plan.placementTest?.languageResult,
                testRow: PlanTestRow(goalId: context.goal.id, plan: context.plan))
            } else {
              PlanStandingSheet(
                goalID: context.goal.id, completed: (context.plan.numbers, progress)
              ) { link in
                then = .open(link)
                self.sheet = nil
              }
            }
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
          case .choice(let choice):
            SuggestionSheet {
              PlanSuggestionSection(context: context, answer: $slotAnswer, sheetChoice: choice)
            }
          }
        }
        .environment(
          \.planSheetOpen,
          PlanSheetOpen { route in
            then = .open(.route(route))
            self.sheet = nil
          } subscribe: {
            then = .subscribe
            self.sheet = nil
          }
        )
        .zoonkSheet()
      }
  }

  private func doThen() {
    switch then {
    case .open(let link): router.open(link: link)
    case .subscribe: router.present(.subscription)
    case nil: break
    }

    then = nil
  }
}

extension GoalPlan {
  var wholeChapters: [PlanChapter] {
    var order = [String]()
    var parts = [String: [PlanChapter]]()
    for chapter in stages.flatMap(\.chapters) {
      let key =
        chapter.skills.isEmpty ? chapter.chapterId ?? chapter.skillId ?? chapter.key : "known"
      if parts[key] == nil { order.append(key) }
      parts[key, default: []].append(chapter)
    }

    return order.compactMap { key in
      guard let group = parts[key], let first = group.first else { return nil }
      let state: PlanStage.State =
        group.contains { $0.state == .current }
        ? .current : group.allSatisfy { $0.state == .done } ? .done : .upcoming
      return PlanChapter(
        cells: nil, closers: [], chapterId: first.chapterId, far: first.far, key: key,
        lessonsDone: group.reduce(0) { $0 + $1.lessonsDone },
        lessonsKnown: group.reduce(0) { $0 + ($1.lessonsKnown ?? 0) },
        lessonsTotal: group.reduce(0) { $0 + $1.lessonsTotal },
        skillId: first.skillId, skills: group.flatMap(\.skills), state: state, title: first.title,
        writing: first.writing)
    }
  }
}
