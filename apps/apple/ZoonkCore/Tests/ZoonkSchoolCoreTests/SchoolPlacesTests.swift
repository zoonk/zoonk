import Testing
import ZoonkSchoolCore

/// Who finds a school's people in the app's bar, who the library, and who neither.
struct SchoolPlacesTests {
  private func school(
    _ areas: [String: SchoolHere.Access], isTown: Bool = false, isSolo: Bool = false
  ) -> SchoolHere {
    SchoolHere(
      id: "school", name: "Riverbend School", personID: "person", isTown: isTown, isSolo: isSolo,
      place: "US", timeZone: "UTC", areas: areas)
  }

  @Test func aTeacherHasTheLibraryAndAPrincipalTheSchool() {
    let teacher = school(["people": .see, "classes": .see, "teaching": .change])
    #expect(!teacher.runsSchool)
    #expect(teacher.hasLibrary)
    #expect(!teacher.hasSettings)

    let principal = school(["people": .change, "classes": .change, "teaching": .change])
    #expect(principal.runsSchool)
    #expect(principal.hasSettings)

    // A counselor sees everybody and teaches nobody.
    #expect(school(["people": .see, "teaching": .see]).runsSchool)
  }

  @Test func aTownAndATeacherOnTheirOwnRunNoSchool() {
    #expect(!school(["people": .change, "classes": .change], isTown: true).runsSchool)
    #expect(!school(["people": .change, "classes": .change], isSolo: true).runsSchool)
  }

  @Test func whoeverOnlyPaysHasNoSettings() {
    let payer = school(["money": .change])
    #expect(payer.onlyPays)
    #expect(!payer.hasSettings)

    let secretary = school(["money": .see, "messages": .see])
    #expect(!secretary.onlyPays)
    #expect(secretary.hasSettings)

    // A parent has no part in running the school, its bill included.
    #expect(!school([:]).onlyPays)
  }
}
