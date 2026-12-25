import Foundation

/// What a note says happened: the school's own words, or ours for the kinds it started with.
func noteKindName(key: String, name: String?) -> String {
  if let name { return name }

  return switch key {
  case "goodToKnow":
    String(
      localized: "Good to know", table: "School",
      comment: "A kind of note about a student: something that helps whoever teaches them.")
  case "helped": String(localized: "Helped someone", table: "School")
  case "hurtSomeone": String(localized: "Hurt someone", table: "School")
  case "leftTheRoom": String(localized: "Left the room", table: "School")
  case "onThePhone": String(localized: "On the phone", table: "School")
  case "talkedWithFamily": String(localized: "Talked with the family", table: "School")
  case "workedHard": String(localized: "Worked hard", table: "School")
  default: key
  }
}
