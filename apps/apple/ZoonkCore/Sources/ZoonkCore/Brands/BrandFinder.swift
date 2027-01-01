import Foundation

public enum BrandLesson: Equatable, Identifiable, Sendable {
  /// A course, or a lesson by itself.
  case company(CompanyCourse)
  case lesson(CompanyCourse.Lesson, in: CompanyCourse)
  case zoonk(BrandCourse)

  /// A lesson can be in two courses, and a search finds it in both.
  public var id: String {
    switch self {
    case .company(let course): course.id
    case .lesson(let lesson, let course): "\(course.id)/\(lesson.id)"
    case .zoonk(let course): course.id
    }
  }

  public var productID: String {
    switch self {
    case .company(let course), .lesson(_, let course): course.productID
    case .zoonk(let course): course.productID
    }
  }

  public var hasPhoto: Bool {
    switch self {
    case .company(let course), .lesson(_, let course): course.hasPhoto
    case .zoonk: true
    }
  }

  fileprivate var title: String {
    switch self {
    case .company(let course): course.title
    case .lesson(let lesson, _): lesson.title
    case .zoonk(let course): course.title
    }
  }

  fileprivate var topicID: String? {
    switch self {
    case .company(let course), .lesson(_, let course): course.topicID
    case .zoonk(let course): course.topicID
    }
  }

  fileprivate var about: [String] {
    switch self {
    case .company(let course): [course.productName, course.line ?? ""]
    case .lesson(_, let course): [course.productName, course.title]
    case .zoonk(let course): [course.productName, course.line]
    }
  }

  /// The lesson whose screens say it. A course says nothing its lessons don't.
  fileprivate var saidByID: String? {
    switch self {
    case .company(let course): course.isCourse ? nil : course.lessons.first?.id
    case .lesson(let lesson, _): lesson.id
    case .zoonk: nil
    }
  }

  fileprivate var isInCourse: Bool {
    if case .lesson = self { true } else { false }
  }
}

public struct BrandFinder: Equatable, Sendable {
  /// This many are all on screen at once, so topics and a field would only be more to read.
  private static let mostWithoutTopics = 7
  /// From here someone looks for one lesson instead of reading what each course has. The ones inside a
  /// course aren't on the page to be read through, so it takes more of them.
  private static let mostWithoutFinder = 19

  public let lessons: [CompanyCourse]
  public let courses: [BrandCourse]
  public let topics: [BrandTopic]
  public let isLong: Bool
  private struct Entry: Equatable, Sendable {
    let title: [String]
    let words: [String]
  }

  /// Each course, each lesson in one, and each lesson by itself.
  private let all: [BrandLesson]
  private let index: [Entry]

  public init(lessons: [CompanyCourse], courses: [BrandCourse], topics: [BrandTopic]) {
    self.lessons = lessons
    self.courses = courses
    let all =
      lessons.flatMap { course in
        [.company(course)]
          + (course.isCourse ? course.lessons.map { BrandLesson.lesson($0, in: course) } : [])
      } + courses.map(BrandLesson.zoonk)
    self.all = all
    let listed = all.filter { !$0.isInCourse }
    let hasTopics = listed.count > Self.mostWithoutTopics
    isLong = hasTopics || all.count > Self.mostWithoutFinder
    self.topics =
      hasTopics
      ? topics.filter { topic in listed.contains { $0.topicID == topic.id } } : []
    let names = Dictionary(topics.map { ($0.id, $0.name) }, uniquingKeysWith: { first, _ in first })
    index = all.map { lesson in
      let topic = lesson.topicID.flatMap { names[$0] } ?? ""
      return Entry(
        title: Self.words(lesson.title),
        words: Self.words(([lesson.title, topic] + lesson.about).joined(separator: "\n")))
    }
  }

  public var isEmpty: Bool { all.isEmpty }

  /// What's about the words someone typed, the closest first. Titles find what they can until what
  /// the lessons say is here.
  public func matches(
    words: String, saying: CompanyLessonWords = .init(), language: String = "en"
  ) -> [BrandLesson] {
    find(
      words.trimmingCharacters(in: .whitespacesAndNewlines),
      said: all.map { lesson in lesson.saidByID.flatMap { saying.said[$0] } ?? [] },
      language: language)
  }

  public func lessons(on topicID: BrandTopic.ID) -> [BrandLesson] {
    all.filter { !$0.isInCourse && $0.topicID == topicID }
  }

  public func topicID(for slug: String) -> BrandTopic.ID? {
    var taken = Set<String>()
    for topic in topics {
      let name = Self.topicSlug(topic.name)
      let base = name.isEmpty ? topic.id : name
      var address = base
      var number = 2
      while !taken.insert(address).inserted {
        address = "\(base)-\(number)"
        number += 1
      }
      if address == slug { return topic.id }
    }
    return nil
  }

  private static func normalized(_ input: String) -> String {
    input.decomposedStringWithCanonicalMapping
      .replacingOccurrences(of: #"[\u0300-\u036f]"#, with: "", options: .regularExpression)
      .precomposedStringWithCanonicalMapping.lowercased()
  }

  private static func topicSlug(_ name: String) -> String {
    let slug = normalized(name)
      .replacing(/(^|\s)\.(?=\p{L})/, with: " dot ")
      .replacing("+", with: " plus ")
      .replacing(/([\p{L}\p{N}])#/) { $0.1 + " sharp " }
      .replacing(/[^\p{L}\p{N}\p{M}\s-]/, with: "")
      .replacing(/[\s-]+/, with: "-")
    return String(decoding: slug.utf16.prefix(50), as: UTF16.self)
      .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
  }

  static func words(_ input: String) -> [String] {
    let text = normalized(input).replacing(/([\p{L}\p{N}])([#+]+)(?![\p{L}\p{N}])/) { match in
      match.1 + match.2.replacing("+", with: "plus").replacing("#", with: "sharp")
    }
    var seen = Set<String>()
    var result: [String] = []
    text.enumerateSubstrings(in: text.startIndex..<text.endIndex, options: .byWords) {
      word, _, _, _ in
      if let word, seen.insert(word).inserted { result.append(word) }
    }
    return result
  }

  private static let fillers: [String: Set<String>] = [
    "de":
      "aber alle als am an auch auf aus bei beim bin bis da damit dann das dass dein deine dem den der des die dir doch du ein eine einem einen einer er es fur ganz hab habe haben hat ich ihr im immer in ist ja kann kein keine man mehr mein meine meinem meinen mich mir mit mochte muss nach nicht noch nur oder ohne schon sehr sein sich sie sind so uber um und uns vom von vor war was wenn wer wie will wir wird wo zu zum zur zwischen",
    "en":
      "a about after all am an and any anyone are as at be been before but by can could did do does don for from get had has have how i if in into is it its just like make me more my need no not of off on once one or our out so some still than that the their them then there they this to too up use want was we what when where which who why will with without would you your",
    "es":
      "al algo como con cual cuando de del desde donde el ella ellos en entre es esa ese eso esta este esto hace hacer hasta hay la las le lo los mas mi mis mucho muy ni no nos o para pero por porque puedo que quien quiero se ser si sin sobre son soy su sus tan tener tengo todo todos tu tus un una unas uno unos y ya yo",
    "fr":
      "a ai apres au aussi aux avant avec avoir ca car ce ces cette chez comme comment d dans de des dois donc du elle en est et etre eu faire fait il ils j je l la le les leur lui ma mais me meme mes moi mon ne nos notre on ou par pas peu peux plus pour pourquoi qu quand que quel quelle qui s sa sans se ses si son sont sous sur t ta te tes toi ton tous tout tres tu un une veux vos votre vous y",
    "it":
      "a ad ai al alla alle anche c che chi ci come con cosa cui da dal dalla de degli dei del della delle di dopo dove e ed era essere fare gli ha ho i il in io l la le lo ma me mi mia mie miei mio molto nei nel nella no noi non o ogni per perche piu poi posso prima qual quale quando quanto quella quello questa questo se senza si sia sono su sua sul sulla suo ti tra tu tua tuo tutti tutto un una uno voglio",
    "ja":
      "が から こと この した して しない する せる その た たい たら だ て で です と とき な ない なる に の は へ ほど ます まで も もの や より を ん 方 時",
    "ko": "것 것을 그 나 내 너무 는 더 때 를 수 싶어요 쓸 안 어떻게 에 왜 은 을 이 있어요 저 좀 제 하고 하기 하는 해요",
    "pl":
      "a aby albo ale bez bo by byc co czy dla dlaczego do go i ich ile ja jak jako jest jestem jeszcze juz kiedy kto ktory ma mam mi mnie moge moj moja moje moze na nad nie niz o od on ona po pod przed przez przy raz sa sam sie sobie ta tak tam te tego ten to tu ty tylko u w we z za ze zeby",
    "pt":
      "a ao aos as ate com como da das de dela dele do dos e ela ele em era essa esse esta estao estar este eu faz fazer foi isso isto ja la mais mas me mesmo meu meus minha minhas muito na nao nas nem no nos nossa nosso o os ou para pela pelo pode por porque posso pra pro qual quando que quem quero se sem ser seu seus so sou sua suas tambem tem tenho ter tudo um uma umas uns vai voce",
    "tr":
      "acaba ama bana ben beni benim bir biraz bu bunu cok da daha de degil diye en gibi hem icin ile ise istiyorum kadar ki mi mu nasil ne neden nerede o olarak olan onu sen senin siz sonra su var ve veya ya yok",
  ].mapValues { Set($0.split(separator: " ").map(String.init)) }

  /// Screens say many words, so one of theirs has to be most of the longer word too: "speaking" finds
  /// "speak", and "preço" never finds "precisa".
  private static let saidShare = 0.6

  private func find(_ query: String, said: [[String]], language: String) -> [BrandLesson] {
    let filler = Self.fillers[language] ?? []
    let words = Self.words(query)
    let telling = words.filter { !filler.contains($0) }
    let typed = telling.isEmpty ? words : telling
    var scores = Array(repeating: 0.0, count: index.count)
    for (place, word) in typed.enumerated() {
      let partial = place == typed.count - 1
      let hangul = word.firstMatch(of: /^\p{Script=Hangul}/) != nil
      func isSame(_ candidate: String, isSaid: Bool) -> Bool {
        if word == candidate { return true }
        if filler.contains(candidate) { return false }
        if partial && candidate.hasPrefix(word) { return true }
        var shared = 0
        for (left, right) in zip(word.utf16, candidate.utf16) {
          if left != right { break }
          shared += 1
        }
        let shorter = min(word.utf16.count, candidate.utf16.count)
        let longer = max(word.utf16.count, candidate.utf16.count)
        return shared >= (hangul ? 2 : 4)
          && Double(shared) >= Double(shorter) * (hangul ? 0.5 : 0.65)
          && (!isSaid || Double(shared) >= Double(longer) * Self.saidShare)
      }
      let hits = zip(index, said).map { entry, said in
        entry.words.contains { isSame($0, isSaid: false) }
          || said.contains { isSame($0, isSaid: true) }
      }
      let weight = log(1 + Double(index.count) / Double(max(hits.count(where: { $0 }), 1)))
      for i in index.indices {
        if index[i].title.contains(where: { isSame($0, isSaid: false) }) {
          scores[i] += 2 * weight
        } else if hits[i] {
          scores[i] += weight
        }
      }
    }
    guard let best = scores.max(), best > 0 else { return [] }
    return index.indices.filter { scores[$0] >= best / 2 }.sorted { scores[$0] > scores[$1] }.map {
      all[$0]
    }
  }
}
