import Foundation

/// What a lesson keeps on this device until the school has it, apart from the app's own settings so it
/// goes with whoever logs out.
enum LessonDefaults {
  static var store: UserDefaults { UserDefaults(suiteName: "lessons") ?? .standard }

  /// Every key names whose it is.
  static func forget(_ person: PersonHere) {
    let store = store

    for school in person.who.schools {
      for key in store.dictionaryRepresentation().keys where key.contains(".\(school.personID).") {
        store.removeObject(forKey: key)
      }
    }
  }
}
