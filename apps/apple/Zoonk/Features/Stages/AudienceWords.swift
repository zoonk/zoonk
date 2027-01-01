import Foundation

/// Main's `useAudienceNames` and `useAudienceSwitchWords`: whom lessons are written for, in one
/// name everywhere (a course in the catalog, a plan, a switch), and one question wherever the
/// switch is asked.
enum AudienceWords {
  static func name(_ audience: GoalAudience.Audience) -> String {
    switch audience {
    case .general:
      String(
        localized: "For everyone", table: "Courses",
        comment:
          "Marks lessons or a course written for anyone, which explain the field's terms, beside lessons for people who work in that field."
      )
    case .practitioner:
      String(
        localized: "For professionals", table: "Courses",
        comment:
          "Marks a course written for people who work in its field, such as doctors, beside another course with the same title for everyone."
      )
    }
  }

  static func symbol(_ audience: GoalAudience.Audience) -> String {
    audience == .practitioner ? "briefcase" : "person.2"
  }

  static func question(_ audience: GoalAudience.Audience) -> String {
    switch audience {
    case .general:
      String(
        localized: "Lessons for everyone?", table: "Plan",
        comment:
          "Asks whether the goal's next lessons should be written for anyone, explaining the field's terms"
      )
    case .practitioner:
      String(
        localized: "Lessons for professionals?", table: "Plan",
        comment:
          "Asks whether the goal's next lessons should be written for people who work in its field, such as doctors"
      )
    }
  }

  static func statement(_ audience: GoalAudience.Audience) -> String {
    switch audience {
    case .general:
      String(
        localized: "Lessons for everyone from now on.", table: "Plan",
        comment: "Says the goal's lessons are now written for anyone, explaining the field's terms")
    case .practitioner:
      String(
        localized: "Lessons for professionals from now on.", table: "Plan",
        comment:
          "Says the goal's lessons are now written for people who work in its field, such as doctors"
      )
    }
  }

  /// The title of the choice in Adjust plan, which Plan's row opens it by.
  static var sectionTitle: String {
    String(
      localized: "Who your lessons are for", table: "Plan",
      comment:
        "Title of a choice between lessons written for someone who works in the goal's field or for someone new to it"
    )
  }
}

extension GoalAudience.Audience {
  init(operation value: String?) {
    self = value == "practitioner" ? .practitioner : .general
  }
}
