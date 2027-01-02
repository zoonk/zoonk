import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

@MainActor
struct BoardPhotosTests {
  private func photo(_ name: String) -> PickedFile {
    PickedFile(FileToSend(name: name, type: "image/jpeg", data: Data(name.utf8)))
  }

  @Test func oneThatDidntArriveGoesAgainAsTheSamePhotoAndNoOtherTwice() async throws {
    let board = BoardPhotos()
    board.add(photo("left"))
    board.add(photo("right"))
    var heard: [(name: String, id: UUID)] = []

    await #expect(throws: APIError.network) {
      try await board.send { one in
        heard.append((one.file.name, one.id))
        if one.file.name == "right" { throw APIError.network }
      }
    }
    try await board.send { heard.append(($0.file.name, $0.id)) }

    #expect(heard.map(\.name) == ["left", "right", "right"])
    #expect(heard[1].id == heard[2].id)
    #expect(!board.isUnusable)
  }

  @Test func oneTheSchoolCantReadIsLetGoAndTheRestStay() async throws {
    let board = BoardPhotos()
    board.add(photo("blurred"))
    board.add(photo("right"))

    await #expect(throws: SchoolRefusal.self) {
      try await board.send { _ in throw SchoolRefusal(code: "REFUSED", reason: "unreadable") }
    }
    #expect(board.isUnusable)
    #expect(board.photos.map(\.file.name) == ["right"])
  }

  @Test func oneThatLeftCantBeTakenOutAsIfItNeverDid() async throws {
    let board = BoardPhotos()
    board.add(photo("left"))
    board.add(photo("right"))

    try await board.send { going in
      board.remove(going)
      #expect(board.photos.contains { $0.id == going.id })
      if let next = board.photos.last, next.id != going.id { board.remove(next) }
    }
    #expect(board.photos.map(\.file.name) == ["left"])
  }

  @Test func oneWhoseAnswerWasLostStaysSinceTheSchoolMayHaveIt() async throws {
    let board = BoardPhotos()
    board.add(photo("left"))

    await #expect(throws: APIError.network) {
      try await board.send { _ in throw APIError.network }
    }
    try board.remove(#require(board.photos.first))
    #expect(board.photos.map(\.file.name) == ["left"])
  }
}
