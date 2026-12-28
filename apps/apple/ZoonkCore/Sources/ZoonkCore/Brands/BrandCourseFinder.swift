import Foundation

public struct BrandCourseFinder: Equatable, Sendable {
  public enum Filter: Equatable, Sendable {
    case all, start
    case topic(String)
  }

  public struct Match: Equatable, Identifiable, Sendable {
    public let course: BrandCourse
    public let group: String?
    public let step: Int?
    public var id: String { course.id }
  }

  public let topics: [BrandTopic]
  public let courses: [BrandCourse]
  public let hasStart: Bool
  private let names: [String: String]
  private struct Entry: Equatable, Sendable {
    let title: [String]
    let words: [String]
  }

  private let index: [Entry]

  public init(courses: [BrandCourse], topics: [BrandTopic]) {
    self.courses = courses
    let names = Dictionary(topics.map { ($0.id, $0.name) }, uniquingKeysWith: { first, _ in first })
    self.names = names
    let showTopics = courses.count >= 8
    self.topics =
      showTopics
      ? topics.filter { topic in courses.contains { $0.topicID == topic.id } } : []
    hasStart = showTopics && courses.contains(where: \.isHowTo)
    index = courses.map { course in
      let topic = course.topicID.flatMap { names[$0] } ?? ""
      return Entry(
        title: Self.words(course.title),
        words: Self.words(
          ([course.title, course.line, topic, course.productName] + course.lessons).joined(
            separator: "\n")))
    }
  }

  public func matches(_ filter: Filter, words: String, language: String = "en") -> [Match] {
    let query = words.trimmingCharacters(in: .whitespacesAndNewlines)
    let selection = query.isEmpty ? filter : .all
    switch selection {
    case .start:
      let steps = courses.filter(\.isHowTo)
      let multiple = Set(steps.map(\.productID)).count > 1
      var counts: [String: Int] = [:]
      return steps.map { course in
        counts[course.productID, default: 0] += 1
        return Match(
          course: course,
          group: multiple ? course.productName : course.topicID.flatMap { names[$0] },
          step: counts[course.productID])
      }
    case .topic(let id):
      return courses.filter { $0.topicID == id }.map { Match(course: $0, group: nil, step: nil) }
    case .all:
      let result = query.isEmpty ? courses : find(query, language: language)
      return result.map { Match(course: $0, group: $0.topicID.flatMap { names[$0] }, step: nil) }
    }
  }

  public func filter(for slug: String?) -> Filter {
    guard let slug else { return .all }
    var taken = Set<String>()
    if hasStart {
      if slug == "start" { return .start }
      taken.insert("start")
    }
    for topic in topics {
      let name = Self.topicSlug(topic.name)
      let base = name.isEmpty ? topic.id : name
      var address = base
      var number = 2
      while !taken.insert(address).inserted {
        address = "\(base)-\(number)"
        number += 1
      }
      if address == slug { return .topic(topic.id) }
    }
    return .all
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

  private static func words(_ input: String) -> [String] {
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

  private func find(_ query: String, language: String) -> [BrandCourse] {
    let filler = Self.fillers[language] ?? []
    let words = Self.words(query)
    let telling = words.filter { !filler.contains($0) }
    let typed = telling.isEmpty ? words : telling
    var scores = Array(repeating: 0.0, count: index.count)
    for (place, word) in typed.enumerated() {
      let partial = place == typed.count - 1
      let hangul = word.firstMatch(of: /^\p{Script=Hangul}/) != nil
      func matches(_ candidate: String) -> Bool {
        if word == candidate { return true }
        if filler.contains(candidate) { return false }
        if partial && candidate.hasPrefix(word) { return true }
        var shared = 0
        for (left, right) in zip(word.utf16, candidate.utf16) {
          if left != right { break }
          shared += 1
        }
        let shorter = min(word.utf16.count, candidate.utf16.count)
        return shared >= (hangul ? 2 : 4)
          && Double(shared) >= Double(shorter) * (hangul ? 0.5 : 0.65)
      }
      let hits = index.map { $0.words.contains(where: matches) }
      let weight = log(1 + Double(index.count) / Double(max(hits.count(where: { $0 }), 1)))
      for i in index.indices {
        if index[i].title.contains(where: matches) {
          scores[i] += 2 * weight
        } else if hits[i] {
          scores[i] += weight
        }
      }
    }
    guard let best = scores.max(), best > 0 else { return [] }
    return index.indices.filter { scores[$0] >= best / 2 }.sorted { scores[$0] > scores[$1] }.map {
      courses[$0]
    }
  }
}
