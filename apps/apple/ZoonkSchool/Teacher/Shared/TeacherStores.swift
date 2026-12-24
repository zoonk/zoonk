import Foundation
import ZoonkSchoolsAPI

/// The kinds of change a teacher makes with no signal.
@MainActor
struct TeacherKinds {
  let roll: RollKind
  let room: RoomKind
  let sheet: SheetKind

  init(client: SchoolsClient) {
    roll = RollKind(client: client)
    room = RoomKind(client: client)
    sheet = SheetKind(client: client)
  }

  var all: [any SchoolWaitingKind] { [roll, room, sheet] }
}

/// Everything a teacher's screens read and change.
@MainActor
final class TeacherStores {
  let attendance: AttendanceStore
  let classes: ClassesStore
  let writing: WritingStore
  let room: RoomStore
  let tests: TestsStore
  let keptDay: KeptDay

  init(
    client: SchoolsClient, cache: SchoolCache, kept: KeptThings, waiting: WaitingChanges,
    today: TodayStore, kinds: TeacherKinds
  ) {
    let keptDay = KeptDay(client: client, kept: kept, sessions: cache.session, today: today)
    let attendance = AttendanceStore(
      client: client, cache: cache, today: today, waiting: waiting, kind: kinds.roll)
    attendance.kept = { keptDay.rolls }
    kinds.roll.whenSaved = { input, saved in
      attendance.settle(input, saved)
      Task { await keptDay.renew(isChanged: true) }
    }
    self.attendance = attendance
    classes = ClassesStore(client: client, cache: cache)
    writing = WritingStore(client: client, cache: cache)
    let room = RoomStore(
      client: client, cache: cache, kept: kept, waiting: waiting, kind: kinds.room)
    self.room = room
    let tests = TestsStore(
      client: client, cache: cache, kept: kept, waiting: waiting, kind: kinds.sheet)
    self.tests = tests
    kinds.sheet.whenSaved = tests.settle
    keptDay.whenRenewed = { day in
      await room.keepReady(
        day.today.meetings.compactMap { one in
          one.classSubjectId.map {
            .init(place: RoomPlace(classID: one.classId, classSubjectID: $0), day: one.day)
          }
        })
    }
    self.keptDay = keptDay
  }
}
