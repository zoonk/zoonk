import Testing
import ZoonkSchoolCore

@Suite("Which students of a class minutes are for")
struct PickedStudentsTests {
  @Test("One of two leaving the class never gives the rest of it their minutes")
  func aSubsetStaysASubset() {
    let now = PickedStudents(here: ["a", "c"], saved: ["a", "b"])

    #expect(now.picked == ["a"])
    #expect(!now.isEveryone)
    #expect(now.listed == ["a"])
  }

  @Test("With all of them gone it starts with everybody, and says so")
  func everybodyLeft() {
    let now = PickedStudents(here: ["c", "d"], saved: ["a", "b"])

    #expect(now.isEveryone)
    #expect(now.listed.isEmpty)
  }

  @Test("Each of the class picked by hand is the class")
  func pickedOneByOne() {
    var now = PickedStudents(here: ["a", "b"], saved: ["a"])
    now.toggle("b")
    #expect(now.listed.isEmpty)

    now.toggleEveryone()
    #expect(now.picked.isEmpty)
  }
}
