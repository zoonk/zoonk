import SwiftUI

/// Main's `ChangeEffect`: what a plan change does, as the lessons it adds and takes out and the
/// topics they're from, or whom the lessons ahead are written for.
enum PlanChangeEffect {
  static func audienceText(_ audience: PlanEffect.AudienceMove) -> String {
    audience.after == "practitioner"
      ? String(
        localized:
          "Your next lessons will use the field's terms and cases. Finished lessons stay done.",
        table: "Plan",
        comment: "What switching to lessons for someone who works in the goal's field does")
      : String(
        localized:
          "Your next lessons will explain the field's terms as they come up. Finished lessons stay done.",
        table: "Plan",
        comment: "What switching to lessons for someone new to the goal's field does")
  }

  /// "+3 lessons", "−2 lessons": each count a change moves, as signed counts.
  static func lessonCounts(_ effect: PlanEffect) -> [String] {
    var counts: [String] = []

    if effect.lessonsAdded > 0 {
      counts.append(
        String(
          localized: "+\(effect.lessonsAdded) lessons", table: "Plan", locale: .appLanguage,
          comment: "Lessons a change adds to the learner's plan, as a signed count."))
    }

    if effect.lessonsRemoved > 0 {
      counts.append(
        String(
          localized: "−\(effect.lessonsRemoved) lessons", table: "Plan", locale: .appLanguage,
          comment:
            "Lessons a change takes out of the learner's plan, as a signed count with a minus sign."
        ))
    }

    return counts
  }

  /// The one line a learner would notice: whom the lessons are for, else the lessons it moves.
  static func consequence(_ effect: PlanEffect?) -> String? {
    guard let effect else { return nil }

    if let audience = effect.audience {
      return audienceText(audience)
    }

    let counts = lessonCounts(effect)
    return counts.isEmpty ? nil : counts.joinedFacts()
  }
}

/// Main's `PlanEffectDiff`: the lessons a change adds and takes out, and the topics they're from.
/// `summary` false where the screen's own words already count the lessons. `repriced` says the
/// learner accepted other numbers: the ones under it are today's, to answer again.
struct PlanEffectDiff: View {
  let effect: PlanEffect?
  var repriced = false
  var summary = true
  var title: String?

  var body: some View {
    let moves = effect?.movesLessons == true && effect?.audience == nil
    let topics = effect?.topics ?? []

    if repriced || effect?.audience != nil || moves {
      VStack(alignment: .leading, spacing: 4) {
        if repriced {
          Group {
            if effect != nil {
              Text(
                "Your plan changed since you saw this. Here's what it does now.", tableName: "Plan",
                comment:
                  "Over a plan change the learner accepted: its numbers changed since it was worked out, so it asks again with today's"
              )
            } else {
              Text(
                "Your plan stays as it is.", tableName: "Plan",
                comment: "A plan change that would change nothing anymore")
            }
          }
          .typeStyle(.note.weight(.medium))
        }

        if let audience = effect?.audience {
          Text(PlanChangeEffect.audienceText(audience))
            .typeStyle(.note)
        }

        if moves, let effect {
          if summary {
            FactSegments(PlanChangeEffect.lessonCounts(effect))
              .typeStyle(.data)
              .monospacedDigit()
          }

          let names = planTopicList(topics)
          if !topics.isEmpty, title?.contains(names) != true {
            Text(names)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
      }
    }
  }
}

/// Main's `useTopicNames`: a notice's item number ("12 Noções…") would read as a count.
func planTopicList(_ names: [String], named: Int = 3) -> String {
  let words = names.prefix(named).map {
    String(
      localized: "“\(planTopicWords($0))”", table: "Plan", locale: .appLanguage,
      comment: "One topic title in a list of topics affected by a plan change")
  }

  guard names.count > named else {
    return words.formatted(.list(type: .and))
  }

  return String(
    localized:
      "\(words.joined(separator: ", ")) and \(names.count - named) more topics",
    table: "Plan", locale: .appLanguage, comment: "A few topic names and how many more")
}

/// Lesson names are examples, since one name can stand for several lessons: the list ends "and
/// more", never with a count that wouldn't add up.
func planLessonList(_ names: [String], named: Int) -> String {
  guard names.count > named else {
    return names.formatted(.list(type: .and))
  }

  return String(
    localized: "\(names.prefix(named).joined(separator: ", ")) and more", table: "Plan",
    comment:
      "A few of the lessons a plan change affects, as examples; the full count is shown beside them"
  )
}

func planTopicWords(_ name: String) -> String {
  let numbered = /^\s*\d{1,3}(?:\.\d{1,3})*\.?\s+(?<text>\S.*)$/.dotMatchesNewlines()
  let coded = /^\s*[A-Z]{1,3}\d{1,3}\s*[-–—:]\s+(?<text>\S.*)$/.dotMatchesNewlines()

  if let match = try? numbered.wholeMatch(in: name) {
    return String(match.text)
  }

  if let match = try? coded.wholeMatch(in: name) {
    return String(match.text)
  }

  return name
}
