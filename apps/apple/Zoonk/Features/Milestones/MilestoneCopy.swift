import Foundation

/// A milestone's title and the line under it, on the story's milestone screen.
struct MilestoneCopy {
  let milestone: Milestone
  /// The buddy's name, as the learner sees it.
  let buddy: String

  var title: String {
    switch milestone.kind {
    case "belt":
      ProgressBelt(rawValue: milestone.key).map {
        String(
          localized: "\(String(localized: $0.localizedTitle))!", table: "Session",
          comment: "A new belt's ceremony title")
      } ?? String(localized: "A new belt!", table: "Session", comment: "A new belt's ceremony")
    case "buddyStage":
      String(
        localized: "\(buddy) grew up!", table: "Session", comment: "The buddy's new stage")
    case "glasses":
      glassesTitle
    default:
      String(localized: "A new badge!", table: "Session", comment: "A badge's ceremony")
    }
  }

  var detail: String {
    switch milestone.kind {
    case "belt":
      String(
        localized: "Your Brain Power earned it.", table: "Session",
        comment: "What earned a new belt")
    case "buddyStage":
      milestone.key == "adult"
        ? String(
          localized: "\(buddy) is fully grown, thanks to your Brain Power.",
          table: "Session", comment: "The buddy's last stage")
        : String(
          localized: "Your Brain Power helped \(buddy) grow.",
          table: "Session", comment: "The buddy's next stage")
    case "glasses":
      glassesDetail
    default:
      ""
    }
  }

  private var glassesTitle: String {
    switch milestone.key {
    case "star": String(localized: "Star glasses!", table: "Session", comment: "Glasses earned")
    case "aviator":
      String(localized: "Aviator glasses!", table: "Session", comment: "Glasses earned")
    case "catEye":
      String(localized: "Cat-eye glasses!", table: "Session", comment: "Glasses earned")
    case "retro": String(localized: "Retro glasses!", table: "Session", comment: "Glasses earned")
    case "monocle": String(localized: "A monocle!", table: "Session", comment: "Glasses earned")
    case "diamond":
      String(localized: "Diamond glasses!", table: "Session", comment: "Glasses earned")
    case "heart": String(localized: "Heart glasses!", table: "Session", comment: "Glasses earned")
    case "shutter":
      String(localized: "Shutter glasses!", table: "Session", comment: "Glasses earned")
    case "halfMoon":
      String(localized: "Half-moon glasses!", table: "Session", comment: "Glasses earned")
    case "goggles": String(localized: "Goggles!", table: "Session", comment: "Glasses earned")
    case "hexagon":
      String(localized: "Hexagon glasses!", table: "Session", comment: "Glasses earned")
    case "flipUp":
      String(localized: "Flip-up glasses!", table: "Session", comment: "Glasses earned")
    default: String(localized: "New glasses!", table: "Session", comment: "Glasses earned")
    }
  }

  private var glassesDetail: String {
    switch milestone.key {
    case "star":
      String(
        localized: "For beating your first stage.", table: "Session",
        comment:
          "What earned the learner's new glasses. Beating a stage is a game's word: the plan is a path of numbered stages."
      )
    case "aviator":
      String(
        localized: "For beating 5 stages.", table: "Session",
        comment:
          "What earned the learner's new glasses. Beating a stage is a game's word: the plan is a path of numbered stages."
      )
    case "catEye":
      String(
        localized: "For studying on 7 different days.", table: "Session",
        comment: "What earned the glasses")
    case "retro":
      String(
        localized: "For finishing 50 reviews.", table: "Session",
        comment: "What earned the glasses")
    case "monocle":
      String(
        localized: "For beating your plan’s last stage.", table: "Session",
        comment:
          "What earned the learner's new glasses. Beating a stage is a game's word: the plan is a path of numbered stages."
      )
    case "diamond":
      String(
        localized: "For asking your first question.", table: "Session",
        comment: "What earned the glasses")
    case "heart":
      String(
        localized: "For finishing your first call.", table: "Session",
        comment: "What earned the glasses")
    case "shutter":
      String(
        localized: "For finishing your first pronunciation practice.", table: "Session",
        comment: "What earned the glasses")
    case "halfMoon":
      String(
        localized: "For finishing your first writing task.", table: "Session",
        comment: "What earned the glasses")
    case "goggles":
      String(
        localized: "For finishing your first mock exam.", table: "Session",
        comment: "What earned the glasses")
    case "hexagon":
      String(
        localized: "For saving your first mind map.", table: "Session",
        comment: "What earned the glasses")
    case "flipUp":
      String(
        localized: "For getting a past mistake right on a later day.", table: "Session",
        comment: "What earned the glasses")
    default:
      String(
        localized: "They come with your buddy.", table: "Session",
        comment: "What earned the glasses")
    }
  }
}
