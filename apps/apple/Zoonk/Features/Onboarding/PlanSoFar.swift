import SwiftUI

/// Main's `PlanReceipt`, after `lead`, such as a wait's progress.
struct PlanSoFar<Lead: View>: View {
  let facts: [PlanFact]
  @ViewBuilder let lead: () -> Lead

  var body: some View {
    ZoonkList {
      lead()

      Section {
        ForEach(facts) { fact in
          VStack(alignment: .leading, spacing: 2) {
            Text(fact.label)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)

            Text(fact.value)
              .monospacedDigit()

            if let note = fact.note {
              Text(note)
                .typeStyle(.meta)
                .foregroundStyle(.mutedForeground)
            }

            if let daysLeft = fact.daysLeft {
              Text(daysLeft)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
            }
          }
          .accessibilityElement(children: .combine)
        }
      } header: {
        SectionTitle(
          Text(
            "Your plan so far", tableName: "Onboarding",
            comment: "Heading over what the learner's answers have set for their plan"))
      }
    }
  }
}

struct PlanFact: Identifiable, Equatable {
  let id: String
  let label: LocalizedStringResource
  let value: String
  var daysLeft: String?
  var note: String?

  /// `today` is the goal's today, `YYYY-MM-DD`.
  static func all(
    of goal: Components.Schemas.Goal, today: String, locale: Locale = .current
  ) -> [PlanFact] {
    let details = try? PracticeJSON.recode(goal.details, as: Details.self)
    let understood = (try? UnderstoodFacts(goal)).map {
      UnderstoodRows.languageRows(facts: $0, locale: locale)
        + UnderstoodRows.detailRows(facts: $0, cutoff: nil)
    }

    return [
      PlanFact(
        id: "title",
        label: LocalizedStringResource(
          "Goal", table: "Onboarding", comment: "Row naming an understood goal"),
        value: goal.displayName),
      date(of: goal, answered: details?.answered ?? [], today: today),
    ].compactMap { $0 }
      + (understood ?? []).map {
        PlanFact(id: $0.id, label: $0.label, value: $0.value, note: $0.note)
      }
      + [
        level(details, of: goal), audience(of: goal),
        time(of: goal, answered: details?.answered ?? []),
      ].compactMap {
        $0
      }
  }

  private struct Details: Decodable {
    let answered: [String]
    let level: String?
    let levelNote: String?
    let levelTest: LevelTestDetails?

    struct LevelTestDetails: Decodable {
      let lastResult: Result?

      struct Result: Decodable {
        let ranges: [String: LevelRange]
      }
    }

    private enum CodingKeys: String, CodingKey {
      case answered, level, levelNote, levelTest
    }

    init(from decoder: Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)
      answered = (try? container.decodeIfPresent([String].self, forKey: .answered)) ?? []
      level = try? container.decodeIfPresent(String.self, forKey: .level)
      levelNote = try? container.decodeIfPresent(String.self, forKey: .levelNote)
      levelTest = try? container.decodeIfPresent(LevelTestDetails.self, forKey: .levelTest)
    }
  }

  private static func date(
    of goal: Components.Schemas.Goal, answered: [String], today: String
  ) -> PlanFact? {
    let label =
      goal.kind == .exam
      ? LocalizedStringResource(
        "Exam date", table: "Onboarding", comment: "Row with an exam's date")
      : LocalizedStringResource(
        "End date", table: "Onboarding", comment: "Row with the date a goal aims for")

    guard let targetDate = goal.targetDate else {
      return answered.contains("targetDate")
        ? PlanFact(
          id: "date", label: label,
          value: goal.kind == .exam
            ? String(
              localized: "To be confirmed", table: "Onboarding",
              comment: "An exam date that isn't out yet")
            : String(localized: "None set", table: "Plan"))
        : nil
    }

    let days = PlanDate.days(from: today, to: targetDate)

    return PlanFact(
      id: "date", label: label, value: PlanDate.longText(targetDate),
      // Never "0 days": Portuguese's singular covers 0, and a date that's today gets asked again.
      daysLeft: days > 0
        ? String(
          localized: "\(days) days", table: "Onboarding", locale: .appLanguage,
          comment: "How long until a goal's date")
        : nil)
  }

  private static func level(_ details: Details?, of goal: Components.Schemas.Goal) -> PlanFact? {
    guard let details else {
      return nil
    }

    if goal.kind == .language {
      let ranges = PlacementTestResult.skillRanges(in: details.levelTest?.lastResult?.ranges ?? [:])
      guard !ranges.isEmpty else {
        return nil
      }

      return PlanFact(
        id: "level", label: PlacementTestCopy.languageName,
        value: PlacementTestCopy.rangeFacts(ranges).joined(separator: " · "))
    }

    let own = details.level.flatMap(OwnLevel.init(rawValue:))
    let note = details.levelNote?.trimmingCharacters(in: .whitespacesAndNewlines)

    let value: String? =
      if let tested = details.level,
        tested.trimmingCharacters(in: .whitespaces).uppercased()
          .wholeMatch(of: /(A1|A2|B1|B2|C1|C2)\+?/) != nil
      {
        tested
      } else if let own, details.answered.contains("level") {
        String(localized: own.label)
      } else if let note, !note.isEmpty {
        note
      } else {
        own.map { String(localized: $0.label) }
      }

    return value.map {
      PlanFact(
        id: "level",
        label: LocalizedStringResource(
          "What you know", table: "Onboarding",
          comment:
            "Row with what the learner said they already know about their goal's subject, such as \"I know a few things\"."
        ),
        value: $0)
    }
  }

  private static func audience(of goal: Components.Schemas.Goal) -> PlanFact? {
    guard GoalAudience(goal.audience)?.built == .practitioner else {
      return nil
    }

    return PlanFact(
      id: "audience",
      label: LocalizedStringResource(
        "Lessons", table: "Onboarding",
        comment:
          "Row with whom the learner's lessons are written for, such as \"For professionals\""
      ),
      value: AudienceWords.name(.practitioner))
  }

  private static func time(of goal: Components.Schemas.Goal, answered: [String]) -> PlanFact? {
    guard answered.contains("schedule") else {
      return nil
    }

    return PlanFact(
      id: "time",
      label: LocalizedStringResource(
        "Time a day", table: "Onboarding", comment: "Label of the daily study time picker"),
      value: planDurationText(minutes: Double(goal.dailyMinutes)))
  }
}
