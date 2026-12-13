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
        description: undo?.restored ?? lead.map { Text(verbatim: $0) })

      Section {
        SkippedCaption(lessons: skipped) {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(skills.enumerated()), id: \.element) { index, skill in
              if index > 0 {
                Divider()
              }

              row(skill)
            }

            // The caption under the rows is about every row: right under the last one, it would
            // read as that row's own line.
            if skipped > 0 {
              Divider()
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
        Button(action: onRetake) { Text(PlacementTestCopy.takeTestAgain).underline() }
          .resultLinkRow()
          .disabled(pressed != nil || undo?.request.isRunning == true)
      }

      if let testOutLevel, !onboarding {
        BusyButton(isBusy: pressed == .other, action: onTestOut) {
          Text("Take a test to skip \(testOutLevel)", tableName: "Onboarding")
            .underline()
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

  private let skills: [LevelTest.Skill] = [.reading, .listening]

  private var title: Text {
    if let level = result?.startLevel {
      return Text("Start at \(label(level))", tableName: "Onboarding")
    }
    return Text(
      "Your \(Locale.current.languageName(targetLanguage)) level", tableName: "Onboarding")
  }

  private func label(_ code: String) -> String {
    let name: String
    switch code {
    case "A1": name = String(localized: "Beginner", table: "Onboarding")
    case "A2": name = String(localized: "Elementary", table: "Onboarding")
    case "B1": name = String(localized: "Intermediate", table: "Onboarding")
    case "B2": name = String(localized: "Upper intermediate", table: "Onboarding")
    case "C1": name = String(localized: "Advanced", table: "Onboarding")
    case "C2": name = String(localized: "Proficient", table: "Onboarding")
    default: return code
    }
    return [code, name].joinedFacts()
  }

  private func row(_ skill: LevelTest.Skill) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(verbatim: languageSkillName(skill.rawValue))
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
      if let range = result?.ranges?[skill.rawValue] {
        if range.high == range.low {
          Text(verbatim: label(range.low))
        } else {
          Text("\(label(range.low)) to \(label(range.high))", tableName: "Onboarding")
        }
      } else {
        Text(TestCopy.notTested).foregroundStyle(.mutedForeground)
      }
    }
    .typeStyle(.body.weight(.medium))
    .fixedSize(horizontal: false, vertical: true)
    .padding(.vertical, 12)
    .accessibilityElement(children: .combine)
  }

  private var lead: String? {
    if result?.ranges?["reading"] != nil, result?.ranges?["listening"] == nil {
      return String(
        localized:
          "Only reading was tested. If you chose a level, you won’t start above it without a listening test.",
        table: "Onboarding")
    }
    switch result?.startingSkill {
    case "reading":
      return String(
        localized: "Your reading answers set the starting level.", table: "Onboarding")
    case "listening":
      return String(
        localized: "Your listening answers set the starting level.", table: "Onboarding")
    default:
      return String(localized: "Your lessons keep adjusting as you answer.", table: "Onboarding")
    }
  }
}
