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
}

extension LanguageStanding.Target {
  var goalText: String {
    String(localized: "Goal \(label)", table: "Plan", comment: "The learner's goal, such as B1+")
  }
}

/// Main's `LevelValue`: the lessons' level, then the goal, smaller and muted, as "A1 → B1+".
struct LessonLevelValue: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  let standing: LanguageStanding

  var body: some View {
    value
      .typeStyle(standing.level == nil ? .stepHeading : .momentReadout)
      .foregroundStyle(Color(.foreground))
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text("Lesson level", tableName: "Plan", comment: "The level of the lessons in the plan")
      )
      .accessibilityValue(
        Text(
          verbatim: [standing.lessonLabel, standing.target?.goalText].compactMap { $0 }
            .joinedFacts()))
  }

  private var value: Text {
    guard let target = standing.target else { return Text(verbatim: standing.lessonLabel) }

    var environment = EnvironmentValues()
    environment.dynamicTypeSize = dynamicTypeSize
    environment.legibilityWeight = legibilityWeight
    let aim = Text(verbatim: " → \(target.label)")
      .font(TypeStyle.readoutTarget.font(in: environment))
      .foregroundStyle(.mutedForeground)

    return Text("\(Text(verbatim: standing.lessonLabel))\(aim)")
  }
}

extension LanguageStanding.Level {
  fileprivate var direction: String? {
    switch trend {
    case .up:
      String(
        localized: "up since you started", table: "Plan",
        comment: "VoiceOver after a rising estimate")
    case .down:
      String(
        localized: "down since you started", table: "Plan",
        comment: "VoiceOver after a falling estimate")
    case .same, nil: nil
    }
  }

  /// One sentence per skill, since a skill's name can't be dropped into a sentence in every
  /// language.
  fileprivate var estimate: String {
    switch skill {
    case .reading:
      String(
        localized: "Estimated reading level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    case .listening:
      String(
        localized: "Estimated listening level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    case .speaking:
      String(
        localized: "Estimated speaking level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    case .writing:
      String(
        localized: "Estimated writing level: \(label)", table: "Plan",
        comment: "What VoiceOver says for a skill's row; the argument is a CEFR level, such as B2")
    }
  }
}

struct LanguageLevelSheet: View {
  @Environment(\.dismiss) private var dismiss

  let standing: LanguageStanding
  let assessment: PlacementTestResult?
  var testRow: PlanTestRow? = nil

  var body: some View {
    ZoonkList {
      if standing.level == nil, assessment == nil, let testRow {
        Section { testRow }
      }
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
                Text(verbatim: target.goalText).typeStyle(.small)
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
            SkillLevelGrid(standing: standing, assessment: assessment)
          }
        }
        .typeStyle(.body)
      }

      if standing.levels.isEmpty, let assessment, !assessment.skillRanges.isEmpty {
        Section {
          VStack(alignment: .leading, spacing: 4) {
            SectionTitle(Text(PlacementTestCopy.levelTestName(standing.goal.targetLanguage)))
            LanguageLevelRanges(ranges: assessment.ranges)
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
          pinsAction: false)
      }
    }
    .navigationTitle(Text("Your progress", tableName: "Plan"))
    .toolbarTitleDisplayMode(.inline)
    .sheetClose { dismiss() }
  }

  @ViewBuilder private var abilities: some View {
    let done = standing.canDo.filter(\.done)
    if !done.isEmpty {
      Section {
        DisclosureGroup {
          VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(done.enumerated()), id: \.offset) { _, item in
              ability(item)
            }
            if let next = standing.canDo.first(where: { !$0.done }) {
              ability(next)
            }
          }
        } label: {
          Text(
            "Skills", tableName: "Plan",
            comment: "Opens a list of language skills from the learner's units")
        }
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
  let assessment: PlacementTestResult?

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
        if index > 0 { RowDivider() }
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
            Image(systemName: level.trend == .down ? "arrow.down" : "arrow.up")
              .typeStyle(.body)
              .foregroundStyle(level.trend == .up ? Color.successText : Color.mutedForeground)
              .opacity(level.direction == nil ? 0 : 1)
          }
          .gridColumnAlignment(.trailing)
          .frame(minHeight: 44)
          .accessibilityHidden(true)
        }
      }
      if let assessment, !assessment.skillRanges.isEmpty {
        SectionTitle(Text(PlacementTestCopy.levelTestName(standing.goal.targetLanguage)))
          .gridCellColumns(stacked ? 2 : 3)
          .padding(.top, 28)
          .padding(.bottom, 4)
        LanguageLevelRanges(ranges: assessment.ranges, stacked: stacked).rows
      }
    }
  }

  private func name(_ level: LanguageStanding.Level) -> some View {
    Text(verbatim: languageSkillName(level.skill.rawValue))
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

  /// Main's `AlphabetRow` is a list of its own over the path's.
  @State private var nest = UUID()

  var body: some View {
    PlanRouteLink(route: .lesson(lessonId: alphabet.lessonId)) {
      ListRow(
        Text(alphabet.title),
        description: alphabet.pending
          ? Text(
            "Learn to read it", tableName: "Plan",
            comment: "Under an alphabet's or script's name, such as Hangul: opens its lessons.")
          : Text(
            "Practice anytime", tableName: "Plan",
            comment: "The alphabet lesson can be practiced anytime")
      ) {
        RowSymbol("translate")
      }
    }
    .layoutNest(nest)

    if alphabet.pending {
      VStack(alignment: .leading, spacing: 8) {
        // Quiet, so the lesson leads and skipping it stays the learner's other choice.
        BusyButton(isBusy: skip.isRunning) {
          skipAlphabet()
        } label: {
          Text(
            "I can already read it", tableName: "Plan",
            comment: "Skips the alphabet lesson; \"it\" is the language's alphabet")
        }
        .buttonStyle(.ghost.onEdge(.leading))
        .controlSize(.small)
        .layoutFillsCell()

        if skip.outcome == false {
          FailureLine(
            message: LocalizedStringResource(
              "That didn’t work. Try again in a moment.", table: "Plan",
              comment: "Says skipping the alphabet failed"))
        }
      }
      .listRowSeparator(.hidden, edges: .top)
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
