import SwiftUI
import ZoonkSchoolsAPI

/// What comes after an activity on a student's own path.
enum NextOnPath: Hashable, Sendable {
  struct Stop: Hashable, Sendable {
    let assignmentID: String
    let kind: StopKind
    let title: String
    let picture: WirePicture?
  }

  /// It's on none, so what the class does next follows it.
  case offPath
  /// It was the last one.
  case over
  case stop(Stop)

  static func read(_ assignmentID: String, client: SchoolsClient, _ session: AuthenticatedSession?)
    async throws -> NextOnPath
  {
    let seen = try await client.ask(session) {
      try await $0.seeNextStop(body: .json(.init(assignmentId: assignmentID))).ok.body.json.data
    }
    guard let seen else { return .offPath }
    guard let next = seen.value1.next?.value1 else { return .over }

    return .stop(
      Stop(
        assignmentID: next.assignmentId, kind: next.kind == .practice ? .practice : .lesson,
        title: next.title, picture: next.picture))
  }
}

extension SchoolRouter {
  /// In the place of the one that just ended.
  func openNext(_ stop: NextOnPath.Stop) {
    switch stop.kind {
    case .lesson: openNext(SchoolLesson(assignmentID: stop.assignmentID))
    case .practice: openNext(PracticePage(assignmentID: stop.assignmentID))
    }
  }
}

enum NextLabel {
  static let words = Text(
    "Next", tableName: "Study", comment: "[navigation-action] The lesson a student does next.")
}
