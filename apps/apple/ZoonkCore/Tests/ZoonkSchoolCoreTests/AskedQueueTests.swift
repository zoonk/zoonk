import Testing
import ZoonkSchoolCore

struct AskedQueueTests {
  /// The school asks where the child is while the family has a permission open.
  @Test func aChildNobodyCanFindComesFirstWhenItArrivesLater() {
    var queue = empty
    queue.take([trip, photo])
    queue.goOn(of: 2)
    queue.take([missing, trip, photo])

    #expect(queue.questions == [missing, trip, photo])
    #expect(queue.index == 0)
  }

  /// It comes up once: whoever goes on to another question isn't pulled back to it.
  @Test func aRefreshKeepsTheQuestionTheyreOn() {
    var queue = empty
    queue.take([missing, trip, photo])
    queue.goOn(of: 3)
    queue.take([missing, photo, trip])

    #expect(queue.questions[queue.index] == trip)
  }

  @Test func whatTheyAnsweredStaysAfterTheRestToBeChanged() {
    var queue = empty
    queue.take([trip, photo])
    queue.answer(trip.deliveryId, "yes")
    queue.take([photo])
    #expect(queue.questions == [photo, trip])
    #expect(queue.questions[queue.index] == trip)

    // Still there while they pick another answer, and behind a child nobody can find.
    queue.answer(trip.deliveryId, nil)
    queue.take([missing, photo])
    #expect(queue.questions == [missing, photo, trip])
    #expect(queue.index == 0)

    queue.leave()
    #expect(queue.questions == [missing, photo])
  }

  private var empty: AskedQueue<Asked> {
    AskedQueue(id: \.deliveryId, isMissing: { $0.kind == "absence" })
  }
  private var trip: Asked { Asked(deliveryId: "trip", kind: "signature") }
  private var photo: Asked { Asked(deliveryId: "photo", kind: "yesNo") }
  private var missing: Asked { Asked(deliveryId: "missing", kind: "absence") }
}

private struct Asked: Equatable {
  let deliveryId: String
  let kind: String
}
