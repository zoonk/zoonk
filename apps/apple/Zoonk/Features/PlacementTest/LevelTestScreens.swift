import SwiftUI

/// Main's `LevelResult`: each skill's range, or "Not tested yet" for one the test didn't finish,
/// what the test skipped and the lesson the plan goes on with. The plan's has the next level's
/// test-out beside its way on.
struct LanguageTestResultView: View {
  let result: PlacementTestResult?
  let targetLanguage: String
  let testOutLevel: String?
  let pressed: FocusTestPress?
  let failed: Bool
  var undo: PlacementResultUndo?
  var onboarding = false
  /// Onboarding's: the learner's own language, which the app can switch to.
  var appLanguage: String?
  var onRetake: (() -> Void)?
  let onContinue: () -> Void
  let onTestOut: () -> Void

  var body: some View {
    let restored = undo?.restored != nil
    let skipped = restored ? 0 : result?.lessonsSkipped ?? 0

    ZoonkList {
      StepHeader(
        title: restored ? Text(PlacementTestCopy.lessonsSkipped(0)) : title,
        description: undo?.restored)

      Section {
        SkippedCaption(lessons: skipped) {
          Grid(horizontalSpacing: 16, verticalSpacing: 0) {
            LanguageLevelRanges(ranges: result?.ranges, start: start).rows

            // The caption under the rows is about every row: right under the last one, it would
            // read as that row's own line.
            if skipped > 0 {
              RowDivider()
            }
          }
        }
      }

      if let nextLesson = result?.nextLesson, !restored {
        UpNextLessonRow(lesson: nextLesson)
      }

      if let appLanguage, onboarding {
        AppLanguageAction(language: appLanguage)
      }

      if let onRetake {
        Button(action: onRetake) { Text(PlacementTestCopy.takeTestAgain).softLink() }
          .resultLinkRow()
          .disabled(pressed != nil || undo?.request.isRunning == true)
      }

      if let testOutLevel, !onboarding, onRetake == nil, !restored {
        BusyButton(isBusy: pressed == .other, action: onTestOut) {
          Text("Take a test to skip \(testOutLevel)", tableName: "Onboarding")
            .softLink()
        }
        .resultLinkRow()
        .disabled(pressed == .main || undo?.request.isRunning == true)
      }
    }
    .bottomBar(
      note: undo?.failure ?? (failed && pressed == nil ? BarNote(TestCopy.saveFailure) : nil)
    ) {
      undo?.button
      StepButtons(
        canContinue: undo?.request.isRunning != true,
        continueLabel: onboarding
          ? nil
          : onRetake != nil || result?.nextLesson == nil || restored
            ? Text(TestCopy.done) : Text(TestCopy.startLesson),
        onContinue: onContinue)
    }
    .onboardingColumn()
    .announcesStatus(undo?.announcement)
    .environment(\.isSavingAnswer, pressed != nil || undo?.request.isRunning == true).testTop(.open)
  }

  private var start: (skill: String, level: String)? {
    guard undo?.restored == nil, let skill = result?.startingSkill, let level = result?.startLevel
    else { return nil }
    return (skill, level)
  }

  private var title: Text {
    if let level = result?.startLevel {
      return Text("Start at \(level)", tableName: "Onboarding")
        .accessibilityLabel(
          Text("Start at \(PlacementTestCopy.levelLabel(level))", tableName: "Onboarding"))
    }
    return Text(
      "Your \(Locale.current.languageName(targetLanguage)) level", tableName: "Onboarding")
  }
}
