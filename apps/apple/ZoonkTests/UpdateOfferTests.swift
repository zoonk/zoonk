import SwiftUI
import XCTest

@testable import Zoonk

/// A screen this build can't show says the same with and without an update in the store, so the
/// button can come in late without moving what the learner reads.
@MainActor
final class UpdateOfferTests: XCTestCase {
  private let words = "Your version of the app can’t show this yet"

  func testUpdateComesOnlyOnceTheStoreHasOneAndMovesNothing() async throws {
    try await readsWhatVoiceOverReads()

    for inBar in [true, false] {
      for inStore in [false, nil, true] {
        let store = TestGate()
        let isAsked = expectation(description: "The store is asked")
        let update = AppUpdate(version: "2.14.0", defaults: ownDefaults()) { _ in
          isAsked.fulfill()
          await store.wait()
          return inStore
        }
        let window = try show(
          PageLoadFailure(inBar: inBar, label: { EmptyView() }, retry: {})
            .environment(\.needsLatestApp, true)
            .environment(\.appUpdate, update)
            .zoonkStyles())

        await fulfillment(of: [isAsked], timeout: 10)
        try await waitForTestCondition { self.place(in: window) != nil }
        let before = place(in: window)
        XCTAssertFalse(spoken(in: window).contains("Update"))

        store.open()
        await update.askStore()
        if inStore == true {
          try await waitForTestCondition("Update never came") {
            spoken(in: window).contains("Update")
          }
        } else {
          try await Task.sleep(for: .milliseconds(100))
          XCTAssertFalse(spoken(in: window).contains("Update"))
        }
        XCTAssertEqual(place(in: window), before)
        XCTAssertFalse(spoken(in: window).contains("Try again"))
        window.isHidden = true
      }
    }
  }

  func testInAListTheButtonIsNotReadUntilTheStoreHasOne() async throws {
    try await readsWhatVoiceOverReads()

    for inStore in [false, true] {
      let update = AppUpdate(version: "2.14.0", defaults: ownDefaults()) { _ in inStore }
      let window = try show(
        ZoonkList {
          Section { Text(.cantShowYet) }
          Section { UpdateOffer().buttonStyle(.outline) }
        }
        .environment(\.appUpdate, update)
        .zoonkStyles())
      try await waitForTestCondition { self.place(in: window) != nil }
      await update.askStore()
      if inStore {
        try await waitForTestCondition { spoken(in: window).contains("Update") }
      } else {
        try await Task.sleep(for: .milliseconds(100))
        XCTAssertFalse(spoken(in: window).contains("Update"))
      }
      window.isHidden = true
    }
  }

  private func place(in window: UIWindow) -> CGRect? {
    accessibilityElements(in: window).first { $0.accessibilityLabel == words }?.accessibilityFrame
  }
}
