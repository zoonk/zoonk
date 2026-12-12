import SwiftUI

func languageSkillName(_ skill: String) -> String {
  switch skill {
  case "reading": String(localized: "Reading", table: "Plan", comment: "A language skill")
  case "listening": String(localized: "Listening", table: "Plan", comment: "A language skill")
  case "speaking": String(localized: "Speaking", table: "Plan", comment: "A language skill")
  default: String(localized: "Writing", table: "Plan", comment: "A language skill")
  }
}

extension LanguageStanding {
  var lessonLabel: String {
    level?.label
      ?? String(
        localized: "Not yet", table: "Progress",
        comment: "[stat-placeholder] A stat without a value yet")
  }

  var risingSkills: [Level] {
    levels.filter { $0.trend == "up" }.sorted { $0.gain > $1.gain }
  }

  var rise: String? {
    let rises = risingSkills
    guard let first = rises.first else { return nil }
    if rises.count == 1 { return first.rise }

    let names = rises.map { languageSkillName($0.skill) }.formatted(
      .list(type: .and).locale(.appLanguage))
    return String(
      localized: "\(names) estimates have risen since you started", table: "Plan",
      comment: "Two or more language skills, listed by name")
  }
}

extension LanguageStanding.Target {
  var goalText: String {
    String(localized: "Goal \(label)", table: "Plan", comment: "The learner's goal, such as B1+")
  }
}

struct LessonLevelValue: View {
  let standing: LanguageStanding

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Lesson level", tableName: "Plan", comment: "The level of the lessons in the plan")
        .typeStyle(.rowTitle)
        .foregroundStyle(.mutedForeground)
      AccessibilityStack(alignment: .firstTextBaseline, spacing: 12, stackedSpacing: 4) {
        Text(verbatim: standing.lessonLabel)
          .typeStyle(standing.level == nil ? .nextBlockTitle : .momentReadout)
        if let target = standing.target {
          Text(verbatim: target.goalText)
            .typeStyle(.readoutTarget)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
    .accessibilityElement(children: .combine)
  }
}

extension LanguageStanding.Level {
  fileprivate var gain: Double {
    let label = startLabel.replacingOccurrences(of: "+", with: "")
    guard let index = LanguageLevelBar.bands.firstIndex(of: label) else { return 0 }
    return score - Double(index) - (startLabel.hasSuffix("+") ? 0.5 : 0)
  }

  fileprivate var direction: String? {
    switch trend {
    case "up":
      String(
        localized: "up since you started", table: "Plan",
        comment: "VoiceOver after a rising estimate")
    case "down":
      String(
        localized: "down since you started", table: "Plan",
        comment: "VoiceOver after a falling estimate")
    default: nil
    }
  }

  fileprivate var rise: String {
    switch skill {
    case "reading":
      String(
        localized: "Your reading estimate has risen to \(label) since you started", table: "Plan",
        comment: "A CEFR estimate, such as B2")
    case "listening":
      String(
        localized: "Your listening estimate has risen to \(label) since you started", table: "Plan",
        comment: "A CEFR estimate, such as B2")
    case "speaking":
      String(
        localized: "Your speaking estimate has risen to \(label) since you started", table: "Plan",
        comment: "A CEFR estimate, such as B2")
    default:
      String(
        localized: "Your writing estimate has risen to \(label) since you started", table: "Plan",
        comment: "A CEFR estimate, such as B2")
    }
  }

  /// One sentence per skill, since a skill's name can't be dropped into a sentence in every
  /// language.
  fileprivate var estimate: String {
    switch skill {
    case "reading":
      String(
        localized: "Estimated reading level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    case "listening":
      String(
        localized: "Estimated listening level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    case "speaking":
      String(
        localized: "Estimated speaking level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    default:
      String(
        localized: "Estimated writing level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    }
  }
}

struct LanguageLevelSheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var callStart = CallStart()

  let standing: LanguageStanding
  let assessment: PlacementTestResult?

  var body: some View {
    ZoonkList {
      Section {
        SectionTitle(
          Text("Lesson level", tableName: "Plan", comment: "The level of the lessons in the plan")
        ) {
          Text(verbatim: standing.lessonLabel)
        }
      }

      Section {
        VStack(alignment: .leading, spacing: 12) {
          SectionTitle(
            Text("Practice estimates", tableName: "Plan", comment: "Language skill estimates")
          ) {
            if let target = standing.target {
              HStack(spacing: 6) {
                Capsule().fill(Color(.foreground)).frame(width: 2, height: 12)
                  .accessibilityHidden(true)
                Text(verbatim: target.goalText)
              }
            }
          }
          if standing.levels.isEmpty {
            LanguageLevelBar(value: .range(nil))
              .overlay {
                if let target = standing.target {
                  MeterTick(share: LanguageLevelBar.share(target.score))
                }
              }
              .accessibilityHidden(true)
            Text(
              "Your level shows here once you practice.", tableName: "Plan",
              comment: "Before the first skill estimate"
            )
            .foregroundStyle(.mutedForeground)
          } else {
            SkillLevelGrid(standing: standing)
            if let rise = standing.rise {
              HStack(alignment: .firstTextBaseline, spacing: 12) {
                Image(systemName: "arrow.up.right").foregroundStyle(Color.successText)
                  .accessibilityHidden(true)
                Text(verbatim: rise)
              }
            }
            Text(
              "These estimates guide practice difficulty. Certificates follow the lessons completed in your plan.",
              tableName: "Plan", comment: "Why skills and lessons can show different levels"
            )
            .foregroundStyle(.mutedForeground)
          }
        }
        .typeStyle(.body)
      }

      if let assessment, !assessment.skillRanges.isEmpty {
        Section {
          VStack(alignment: .leading, spacing: 4) {
            SectionTitle(Text(PlacementTestCopy.levelTestName(standing.goal.targetLanguage)))
            ForEach(assessment.skillRanges, id: \.skill) { item in
              Text(verbatim: PlacementTestCopy.skillRange(item.skill, item.range))
                .typeStyle(.body)
            }
          }
        }
      }

      abilities

      if standing.speaking != nil {
        Section {
          PlanRouteLink(route: .speaking) {
            SpeakingPracticeRow()
          }
        }
      }
      if let mock = standing.speakingMock {
        SpeakingMockSection(
          goalId: standing.goal.id, mock: mock, paused: standing.speakingMockPaused,
          start: callStart, pinsAction: false)
      }
    }
    .onDisappear { callStart.leave() }
    .navigationTitle(Text("Your progress", tableName: "Plan"))
    .toolbarTitleDisplayMode(.inline)
    .sheetClose { dismiss() }
  }

  @ViewBuilder private var abilities: some View {
    let done = standing.canDo.filter(\.done)
    if !done.isEmpty {
      Section {
        ForEach(Array(done.enumerated()), id: \.offset) { _, item in
          ability(item)
        }
        if let next = standing.canDo.first(where: { !$0.done }) {
          ability(next)
        }
      } header: {
        SectionTitle(
          Text(
            "I can already…", tableName: "Plan", comment: "Section of what a finished unit taught"))
      }
    }
  }

  private func ability(_ item: LanguageStanding.Ability) -> some View {
    Label {
      Text(verbatim: item.text)
        .foregroundStyle(item.done ? Color(.foreground) : Color.mutedForeground)
    } icon: {
      CanDoMark(done: item.done)
    }
    .accessibilityValue(
      item.done
        ? Text("")
        : Text(
          "Not yet", tableName: "Progress", comment: "[stat-placeholder] A stat without a value yet"
        ))
  }
}

private struct SkillLevelGrid: View {
  @Environment(\.stacksContent) private var stacks
  @ScaledMetric(relativeTo: .caption) private var bandWidth = 22.0
  let standing: LanguageStanding

  var body: some View {
    ViewThatFits(in: .horizontal) {
      if !stacks { grid(stacked: false) }
      grid(stacked: true)
    }
  }

  private func grid(stacked: Bool) -> some View {
    Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 0) {
      GridRow {
        if !stacked { Color.clear.frame(width: 0, height: 0) }
        HStack(spacing: 2) {
          ForEach(LanguageLevelBar.bands, id: \.self) { band in
            Text(verbatim: band)
              .typeStyle(.small)
              .monospacedDigit()
              .frame(minWidth: stacked ? 0 : bandWidth, maxWidth: .infinity)
          }
        }
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
        Color.clear.frame(width: 0, height: 0)
      }
      ForEach(Array(standing.levels.enumerated()), id: \.element.skill) { index, level in
        if index > 0 { Divider() }
        if stacked {
          name(level).gridCellColumns(2).padding(.top, 8)
        }
        GridRow {
          if !stacked { name(level).fixedSize() }
          LanguageLevelBar(value: .estimate(level.score))
            .overlay {
              if let target = standing.target {
                MeterTick(share: LanguageLevelBar.share(target.score))
              }
            }
            .accessibilityHidden(true)
          HStack(spacing: 2) {
            Text(verbatim: level.label).typeStyle(.data.weight(.medium))
            Image(systemName: level.trend == "down" ? "arrow.down" : "arrow.up")
              .typeStyle(.body)
              .foregroundStyle(level.trend == "up" ? Color.successText : Color.mutedForeground)
              .opacity(level.direction == nil ? 0 : 1)
          }
          .gridColumnAlignment(.trailing)
          .frame(minHeight: 44)
          .accessibilityHidden(true)
        }
      }
    }
  }

  private func name(_ level: LanguageStanding.Level) -> some View {
    Text(verbatim: languageSkillName(level.skill))
      .typeStyle(.rowTitle)
      .accessibilityLabel(Text(verbatim: level.estimate))
      .accessibilityValue(Text(verbatim: level.direction ?? ""))
  }
}

struct PlanAlphabetRow: View {
  @Environment(PlanStore.self) private var store

  let alphabet: LanguageUnitsOverview.Alphabet
  let goalId: String
  /// The Plan's, above its panes.
  let skip: VisitRequest<Bool>

  var body: some View {
    PlanRouteLink(route: .lesson(lessonId: alphabet.lessonId)) {
      Label {
        VStack(alignment: .leading, spacing: 2) {
          Text(alphabet.title)
          Group {
            if alphabet.pending {
              Text(
                "Your first lesson", tableName: "Plan",
                comment: "The alphabet lesson comes first in the plan")
            } else {
              Text(
                "Practice anytime", tableName: "Plan",
                comment: "The alphabet lesson can be practiced anytime")
            }
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      } icon: {
        Image(systemName: "character.book.closed")
      }
    }

    if alphabet.pending {
      Button {
        skipAlphabet()
      } label: {
        Text(
          "I can already read it", tableName: "Plan",
          comment: "Skips the alphabet lesson; \"it\" is the language's alphabet"
        )
        .frame(maxWidth: .infinity, alignment: .leading)
        .paddedAsDividedRow()
      }
      .disabled(skip.isRunning)
      .padsItselfAsDividedRow()

      if skip.outcome == false {
        FailureLine(
          message: LocalizedStringResource(
            "That didn't work. Try again in a moment.", table: "Plan",
            comment: "Says skipping the alphabet failed"))
      }
    }
  }

  private func skipAlphabet() {
    skip.run { [store, goalId] in
      switch await store.skipAlphabet(goalId: goalId) {
      case .done(let skipped): skipped
      case .failed: false
      case .obsolete: nil
      }
    }
  }
}
