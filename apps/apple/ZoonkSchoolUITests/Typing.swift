import Foundation
import XCUIAutomation

extension XCUIElement {
  /// On a busy machine the keyboard comes up after the words, and lifts a button away from the tap
  /// that follows. So the words are in once the keyboard stopped moving.
  @MainActor
  func type(_ words: String) {
    typeText(words)
    let keyboard = XCUIApplication().keyboards.firstMatch
    guard keyboard.waitForExistence(timeout: 3) else { return }
    var last = CGRect.null

    for _ in 0..<20 where keyboard.exists && keyboard.frame != last {
      last = keyboard.frame
      Thread.sleep(forTimeInterval: 0.3)
    }
  }
}
