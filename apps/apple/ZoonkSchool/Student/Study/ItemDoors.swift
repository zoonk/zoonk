import SwiftUI
import ZoonkSchoolsAPI

extension Art {
  /// Its own picture, or its kind's, or its subject's: the same one wherever it shows.
  static func item(_ item: StudentItem, languages: [String]) -> Art {
    let kind: PictureKind? =
      switch item.kind {
      case .practice: .practice
      case .quickCheck: .quickCheck
      case .readAloud: .readAloud
      case .test: .test
      case .writing: .writing
      default: nil
      }

    if let kind { return .topic(item.picture, kind: kind) }
    return .own(item.subject, picture: item.picture, languages: languages)
  }

  /// A subject of theirs, or one of its lessons. A language they learn is spoken, whatever its course
  /// is called.
  static func own(
    _ subject: SchoolSchemas.OwnSubject, picture: WirePicture? = nil, languages: [String]
  ) -> Art {
    subject.language == nil
      ? .topic(picture, subject: subject.key, languages: languages)
      : .topic(picture, kind: .talk)
  }
}

/// One thing a student opens, by its picture and its name.
struct ItemDoor: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let item: StudentItem
  let languages: [String]
  let opener: ItemOpener
  /// What it's called here, where a list names it its own way.
  var title: String?
  /// One short thing more, such as its day.
  var line: String?
  var isDone = false

  var body: some View {
    Door(
      title ?? item.title, art: .item(item, languages: languages),
      line: line, isDone: isDone, isBusy: opener.isOpening(item),
      steps: item.path.map { .init(done: $0.done, of: $0.of) },
      open: item.isOpen
        ? {
          guard !opener.isOpening(item) else { return }
          opener.open(item, in: dependencies.student, router)
        } : nil)
  }
}
