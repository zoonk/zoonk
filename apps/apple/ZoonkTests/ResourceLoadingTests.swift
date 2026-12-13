import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class ResourceLoadingTests: XCTestCase {
  /// A page a task covers reads ahead, so a read that fails there is reported once the task closes
  /// and the page shows it, never while the learner can't see it.
  func testAFailedReadBehindATaskIsReportedOnceThePageShowsIt() async throws {
    let session = SessionStore.preview(account: .resourceLoadingTestAccount)
    var reads = 0
    let resource: Resource<Int> = AppCache(session: session).resource(audience: .signedIn) { _ in
      reads += 1
      throw APIError.unavailable
    }
    var sent: [ShownFailureReport] = []
    let cover = Cover()
    try show(
      CoveredPage(resource: resource, cover: cover)
        .environment(session)
        .environment(\.shownFailures, ShownFailures(screen: .plan, send: { sent.append($0) })))

    try await waitForTestCondition("The covered page didn't read ahead") {
      resource.state == .failed(.unavailable)
    }
    try await Task.sleep(for: .milliseconds(100))
    XCTAssertEqual(sent, [])

    cover.isCovered = false
    try await waitForTestCondition("The page didn't report the failure it shows") {
      !sent.isEmpty
    }
    try await Task.sleep(for: .milliseconds(100))

    XCTAssertEqual(sent.map(\.message), ["A learner was shown: content that didn't load"])
    XCTAssertEqual(reads, 1)
  }

  /// A practice screen that reads on its own, such as a challenge, reports a read that failed on our
  /// side as it shows it; an offline read isn't ours, and a resource's failure `.loads` reported.
  func testAPracticeReadThatFailedOnOurSideIsReportedAsItShows() async throws {
    var sent: [ShownFailureReport] = []
    try show(
      VStack {
        PracticeLoadFailureView(error: .unavailable) {}
        PracticeLoadFailureView(error: .network) {}
        PracticeLoadFailureView(error: .unavailable, reports: nil) {}
      }
      .environment(\.shownFailures, ShownFailures(screen: .challenge, send: { sent.append($0) }))
      .environment(AppRouter())
      .zoonkStyles())

    try await waitForTestCondition("The failure didn't report as it showed") { !sent.isEmpty }
    try await Task.sleep(for: .milliseconds(100))

    XCTAssertEqual(
      sent,
      [
        ShownFailureReport(
          message: "A learner was shown: content that didn't load",
          fingerprint: ["shown-failure", "content that didn't load", "challenge"],
          route: "/challenge")
      ])
  }
}

@MainActor
@Observable
private final class Cover {
  var isCovered = true
}

private struct CoveredPage: View {
  let resource: Resource<Int>
  let cover: Cover

  var body: some View {
    Text(verbatim: "Page")
      .loads(resource, refreshable: false)
      .environment(\.isCoveredByTask, cover.isCovered)
  }
}

extension CurrentAccount {
  fileprivate static let resourceLoadingTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false),
      subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test",
      id: "resource-loading-test-user",
      image: nil,
      name: "Learner",
      username: "learner"))
}
