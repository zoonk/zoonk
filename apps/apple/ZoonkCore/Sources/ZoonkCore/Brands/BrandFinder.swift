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
    case .company(let course): [course.productName, course.line ?? "", course.needs ?? ""]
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

  /// What a course says on its row, for a search to show.
  fileprivate var ownSaid: CompanyLessonWords.Said {
    guard case .company(let course) = self, course.isCourse else { return .nothing }
    return .init(lines: [course.line, course.needs].compactMap(\.self))
  }

  fileprivate var isInCourse: Bool {
    if case .lesson = self { true } else { false }
  }
}

/// What a search found, with the line that says so when its title doesn't.
public struct FoundLesson: Equatable, Identifiable, Sendable {
  public let lesson: BrandLesson
  public let line: String?

  public var id: String { lesson.id }

  public init(lesson: BrandLesson, line: String? = nil) {
    self.lesson = lesson
    self.line = line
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
    /// Everything it says of itself, for what someone typed word for word.
    let all: String
    let own: CompanyLessonWords.Said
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
      let words = Self.words(([lesson.title, topic] + lesson.about).joined(separator: "\n"))
      return Entry(
        title: Self.words(lesson.title), words: words, all: Self.phrase(words),
        own: lesson.ownSaid)
    }
  }

  public var isEmpty: Bool { all.isEmpty }

  /// What's about the words someone typed, the closest first. Titles find what they can until what
  /// the lessons say is here.
  public func matches(
    words: String, saying: CompanyLessonWords = .init(), language: String = "en"
  ) -> [FoundLesson] {
    find(
      words.trimmingCharacters(in: .whitespacesAndNewlines),
      said: zip(all, index).map { lesson, entry in
        lesson.saidByID.flatMap { saying.said[$0] } ?? entry.own
      },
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

  private static func phrase(_ words: [String]) -> String {
    " \(words.joined(separator: " ")) "
  }

  /// The words of a text as a search compares them, in order.
  static func words(_ input: String) -> [String] {
    let text = normalized(input).replacing(/([\p{L}\p{N}])([#+]+)(?![\p{L}\p{N}])/) { match in
      match.1 + match.2.replacing("+", with: "plus").replacing("#", with: "sharp")
    }
    var result: [String] = []
    text.enumerateSubstrings(in: text.startIndex..<text.endIndex, options: .byWords) {
      word, _, _, _ in
      if let word { result.append(word) }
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

  /// What a course is called says more of what it's about than anything else it holds, and its code the
  /// least.
  private enum Weight {
    static let title = 2.0
    static let said = 1.0
    static let code = 0.25
    /// For what it says word for word, of itself or on a screen.
    static let asTyped = 2.0
    static let saidAsTyped = 1.0
  }

  private struct Typed {
    /// Screens say many words, so one of theirs has to be most of the longer word too: "speaking"
    /// finds "speak", and "preço" never finds "precisa".
    private static let saidShare = 0.6

    let word: String
    /// Still being typed, so a word it starts is enough.
    let isPartial: Bool
    let filler: Set<String>

    func isIn(_ written: [String], isSaid: Bool = false) -> Bool {
      written.contains { isSame($0, isSaid: isSaid) }
    }

    private func isSame(_ candidate: String, isSaid: Bool) -> Bool {
      if word == candidate { return true }
      if filler.contains(candidate) { return false }
      if isPartial && candidate.hasPrefix(word) { return true }
      var shared = 0
      for (left, right) in zip(word.utf16, candidate.utf16) {
        if left != right { break }
        shared += 1
      }
      guard shared >= 2 else { return false }
      let hangul = word.firstMatch(of: /^\p{Script=Hangul}/) != nil
      let shorter = min(word.utf16.count, candidate.utf16.count)
      let longer = max(word.utf16.count, candidate.utf16.count)
      return shared >= (hangul ? 2 : 4)
        && Double(shared) >= Double(shorter) * (hangul ? 0.5 : 0.65)
        && (!isSaid || Double(shared) >= Double(longer) * Self.saidShare)
    }
  }

  private func find(
    _ query: String, said: [CompanyLessonWords.Said], language: String
  ) -> [FoundLesson] {
    let filler = Self.fillers[language] ?? []
    let asTyped = Self.words(query)
    var seen = Set<String>()
    let words = asTyped.filter { seen.insert($0).inserted }
    let telling = words.filter { !filler.contains($0) }
    let chosen = telling.isEmpty ? words : telling
    let typed = chosen.enumerated().map { place, word in
      Typed(word: word, isPartial: place == chosen.count - 1, filler: filler)
    }

    var scores = Array(repeating: 0.0, count: index.count)
    var whole = 0.0
    for word in typed {
      let shares = zip(index, said).map { entry, said in
        if word.isIn(entry.title) { return Weight.title }
        if word.isIn(entry.words) || word.isIn(said.words, isSaid: true) { return Weight.said }
        return word.isIn(said.code, isSaid: true) ? Weight.code : 0
      }
      let weight = log(1 + Double(index.count) / Double(max(shares.count { $0 > 0 }, 1)))
      whole += weight
      for i in index.indices { scores[i] += weight * shares[i] }
    }

    if asTyped.count > 1 {
      let locale = Locale(identifier: language)
      let phrase = query.lowercased(with: locale)
      for i in index.indices where scores[i] > 0 {
        if index[i].all.contains(Self.phrase(asTyped)) {
          scores[i] += whole * Weight.asTyped
        } else if said[i].lines.contains(where: {
          $0.text.lowercased(with: locale).contains(phrase)
        }) {
          scores[i] += whole * Weight.saidAsTyped
        }
      }
    }

    guard let best = scores.max(), best > 0 else { return [] }
    // The same order each time for what scores the same: as the page has them.
    return index.indices.filter { scores[$0] >= best / 2 }
      .sorted { (scores[$0], $1) > (scores[$1], $0) }
      .map { FoundLesson(lesson: all[$0], line: line(of: index[$0], said: said[$0], for: typed)) }
  }

  /// The screen that says all its title doesn't, or else the first that says any of it.
  private func line(
    of entry: Entry, said: CompanyLessonWords.Said, for typed: [Typed]
  ) -> String? {
    let unnamed = typed.filter { !$0.isIn(entry.title) }
    let says = { (line: CompanyLessonWords.Said.Line) in
      { (word: Typed) in word.isIn(line.words, isSaid: true) }
    }

    let line =
      (unnamed.count > 1 ? said.lines.first { unnamed.allSatisfy(says($0)) } : nil)
      ?? said.lines.first { unnamed.contains(where: says($0)) }
    return line?.text
  }
}
