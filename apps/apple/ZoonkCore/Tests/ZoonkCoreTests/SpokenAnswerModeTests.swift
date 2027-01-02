import XCTest

@testable import ZoonkCore

final class SpokenAnswerModeTests: XCTestCase {
  func testSpeakingIsTheDefault() {
    XCTAssertEqual(mode(), .speak)
    XCTAssertEqual(mode(canListen: true, cantListen: true), .speak, "speaking needs no listening")
  }

  func testCantTalkPlaysTheListeningVersion() {
    XCTAssertEqual(mode(canListen: true, cantTalk: true), .listen)
    XCTAssertEqual(mode(canListen: true, canSpeak: false), .listen)
  }

  func testAScreenThatCantBeSaidOrListenedToIsNeverTyped() {
    XCTAssertEqual(mode(cantTalk: true), .cantAnswer)
    XCTAssertEqual(mode(canSpeak: false), .cantAnswer)
    XCTAssertEqual(mode(canListen: true, cantTalk: true, cantListen: true), .cantAnswer)
    XCTAssertEqual(mode(canListen: true, canSpeak: false, cantListen: true), .cantAnswer)
  }

  func testALineFromMemoryIsBuiltByWhoCantTalk() {
    XCTAssertEqual(mode(canListen: true, cantTalk: true, canBuild: true), .build)
    XCTAssertEqual(mode(canListen: true, canBuild: true), .speak)
    XCTAssertEqual(mode(canBuild: true, answer: .reading(arrangedWords: ["Hola"])), .build)
  }

  func testAnAnsweredScreenShowsTheWayItWasAnswered() {
    XCTAssertEqual(mode(cantTalk: true, answer: .spokenAnswer(text: "Hola")), .typed)
    XCTAssertEqual(
      mode(canListen: true, answer: .listening(arrangedWords: ["Hola"])), .listen)
    XCTAssertEqual(
      mode(canListen: true, cantTalk: true, heard: SpokenHeard(words: [], wordsToPractice: [])),
      .speak)
    XCTAssertEqual(mode(canListen: true, cantTalk: true, answer: .said), .speak)
  }

  private func mode(
    canListen: Bool = false, canSpeak: Bool = true, cantTalk: Bool = false,
    cantListen: Bool = false, canBuild: Bool = false, answer: LessonAnswer? = nil,
    heard: SpokenHeard? = nil
  ) -> SpokenAnswerMode {
    SpokenAnswerMode(
      canListen: canListen, canSpeak: canSpeak, cantTalk: cantTalk, cantListen: cantListen,
      canBuild: canBuild, answer: answer, heard: heard)
  }
}
