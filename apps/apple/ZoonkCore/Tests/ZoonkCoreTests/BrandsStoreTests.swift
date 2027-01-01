import XCTest

@testable import ZoonkCore

@MainActor
final class BrandsStoreTests: XCTestCase {
  func testAFollowThatSharesANameIsSavedOnlyOnceThePersonAgrees() async throws {
    let api = BrandsAPIStub()
    // The list was read before the company subscribed, so the first press can't know it must ask.
    let store = makeStore(api: api)
    await store.followState(id: .brand("bikes")).load()

    guard case .done(.agreementNeeded) = await store.setFollow(.brand("bikes"), agreed: false)
    else {
      return XCTFail("Expected the follow to wait for the agreement")
    }

    XCTAssertEqual(
      store.follow(of: .brand("bikes")), BrandFollow(isFollowing: false, needsAgreement: true))

    guard case .done(.saved) = await store.setFollow(.brand("bikes"), agreed: true) else {
      return XCTFail("Expected the agreed follow to save")
    }

    XCTAssertEqual(store.follow(of: .brand("bikes"))?.isFollowing, true)
  }

  func testAProductAndItsBrandHaveIndependentFollowsAndShareOneAgreement() async {
    let api = BrandsAPIStub()
    let store = makeStore(api: api)
    let product = FollowTarget.product("rack")
    let brand = FollowTarget.brand("bikes")
    await store.followState(id: brand).load()
    await store.followState(id: product).load()
    _ = await store.setFollow(product, agreed: true)
    XCTAssertEqual(store.follow(of: product)?.isFollowing, true)
    XCTAssertFalse(store.follow(of: brand)?.isFollowing == true)
    await store.followState(id: brand).load()
    XCTAssertEqual(store.follow(of: brand)?.needsAgreement, false)
    _ = await store.unfollow(product)
    await store.followState(id: brand).load()
    XCTAssertEqual(store.follow(of: brand)?.needsAgreement, true)
  }

  func testOpeningABrandsNewsTakesItsDotAndTodaysRowAway() async throws {
    let api = BrandsAPIStub(following: [.brand("bikes")])
    let store = makeStore(api: api)
    store.news.beginViewing()
    await store.followed.load()
    await store.news.load()
    XCTAssertEqual(store.news.value?.id, .brand("bikes"))

    store.openNews(.brand("bikes"))

    _ = try await waitForTestCondition("Today still shows the news") { store.news.state == .empty }
    XCTAssertEqual(store.followed.value?.following.map(\.isNew), [false])
  }

  func testABrandsPageThatFailsLeavesTheRowsShownAndCanBeTriedAgain() async {
    let api = BrandsAPIStub()
    let store = makeStore(api: api)
    await store.list.load()
    XCTAssertEqual(store.list.value?.brands.map(\.id), ["bikes"])

    await api.setIsOffline(true)
    await store.loadMore()

    XCTAssertEqual(store.list.value?.brands.map(\.id), ["bikes"])
    XCTAssertTrue(store.loadMoreFailed)

    await api.setIsOffline(false)
    await store.loadMore()

    XCTAssertEqual(store.list.value?.brands.map(\.id), ["bikes", "paper"])
    XCTAssertNil(store.list.value?.nextCursor)
    XCTAssertFalse(store.loadMoreFailed)
  }

  func testAVisitorCanFindAProductOnALaterPageWithoutRepeatedBrands() async {
    let store = makeStore(api: BrandsAPIStub())
    let lookup = store.search("rack")
    await lookup.load()
    XCTAssertEqual(lookup.value?.map(\.id), ["bikes", "paper"])
  }

  func testAFieldThatOffersBrandsReadsOnlyTheOnesItShows() async {
    let api = BrandsAPIStub()
    let offered = makeStore(api: api).suggestions("b")
    await offered.load()
    XCTAssertEqual(offered.value?.map(\.id), ["bikes"])
    let sizes = await api.pageSizes
    XCTAssertEqual(sizes, [6])
  }

  func testALinkInAnotherLanguageOpensTheCompanysLessonsInsteadOfItsPage() async throws {
    let chain = companyCourse("chain", lessons: ["1", "2"])
    let api = BrandsAPIStub(
      held: [chain], linked: ["corrente": chain, "freio": lesson("freio")])
    let store = makeStore(api: api)

    func open(_ slug: String) async -> CompanyCourseOpening {
      for _ in 0..<2 {
        for read in store.reads(ofCourse: slug, brandSlug: "bikes") { await read.load() }
      }
      return store.opening(ofCourse: slug, brandSlug: "bikes")
    }

    await store.profile(slug: "bikes").load()
    let held = await open("chain")
    let asked = await api.asked
    XCTAssertEqual(held, .course(chain))
    XCTAssertEqual(asked, [])

    let translated = await open("corrente")
    XCTAssertEqual(translated, .course(chain))

    let single = await open("freio")
    XCTAssertEqual(single, .lesson)
    await store.lesson(at: CompanyLessonPlace(brandSlug: "bikes", courseSlug: "freio")).load()
    let left = await open("freio")
    XCTAssertEqual(left, .gone)

    let gone = await open("nothing")
    XCTAssertEqual(gone, .gone)

    await api.setIsOffline(true)
    let offline = await open("unread")
    XCTAssertEqual(offline, .failed)
  }

  func testFindingALessonLooksAtEverythingThePageTeaches() {
    let mill = CompanyCourse(
      id: "mill", slug: "mill", title: "Choose a tool", line: "Acabamento de peças", cover: nil,
      language: "en",
      chapters: [
        .init(id: "c", title: "Start", lessons: [.init(id: "1", slug: "m", title: "Mill it")])
      ], productID: "mill", productName: "Mill", topicID: "parts")
    let said = CompanyLessonWords(["1": says("Press Chamfer.")])
    let finder = BrandFinder(
      lessons: [mill], courses: (1...7).map { course("Your drawing \($0)") },
      topics: [BrandTopic(id: "parts", name: "Parts"), BrandTopic(id: "empty", name: "Empty")])
    XCTAssertEqual(
      finder.matches(words: "your draw").map(\.id), (1...7).map { "Your drawing \($0)" })
    XCTAssertEqual(finder.matches(words: "your pecas").map(\.id), ["mill"])
    XCTAssertEqual(finder.matches(words: "chamfer").map(\.id), [])
    XCTAssertEqual(finder.matches(words: "chamfer", saying: said).map(\.id), ["mill"])
    XCTAssertEqual(finder.matches(words: "preserve", saying: said).map(\.id), [])
    XCTAssertEqual(finder.lessons(on: "parts").map(\.id), ["mill"])
    XCTAssertEqual(finder.topics.map(\.id), ["parts"])
  }

  func testSearchOpensTheLessonInsideACourseThatSaysIt() {
    let course = companyCourse("Fit a chain", lessons: ["Measure it", "Close it"])
    let finder = BrandFinder(lessons: [course], courses: [], topics: [])
    let said = CompanyLessonWords(["Close it": says("Snap the quick link shut.")])

    XCTAssertEqual(
      finder.matches(words: "quick link", saying: said),
      [.init(lesson: .lesson(course.lessons[1], in: course), line: "Snap the quick link shut.")])
    XCTAssertEqual(
      finder.matches(words: "measure"), [.init(lesson: .lesson(course.lessons[0], in: course))])
    XCTAssertEqual(finder.matches(words: "fit chain").first?.lesson, .company(course))
  }

  func testSearchShowsWhatALessonSaysBeforeTheOnesThatOnlyHaveItInTheirCode() {
    let finder = BrandFinder(
      lessons: ["Send one", "Wait less", "Pick a timeout"].map { lesson($0) }, courses: [],
      topics: [])
    let said = CompanyLessonWords([
      "Send one": says("This sends it.", code: "{ timeout: 30 }"),
      "Wait less": says("A timeout of 30 seconds stops it."),
      "Pick a timeout": says("Half a minute is plenty."),
    ])
    let found = { finder.matches(words: $0, saying: said) }

    XCTAssertEqual(found("timeout").map(\.id), ["Pick a timeout", "Wait less"])
    XCTAssertEqual(found("timeout").map(\.line), [nil, "A timeout of 30 seconds stops it."])
    XCTAssertEqual(found("sends").map(\.id), ["Send one"])
    XCTAssertEqual(found("sends").map(\.line), [nil])
  }

  func testSearchPutsFirstWhatSaysItWordForWord() {
    let agent = companyCourse(
      "Code review", lessons: ["1", "2"], line: "An agent that reads your code")
    let site = companyCourse(
      "Build a site", lessons: ["3", "4"], line: "A shop online.", needs: "No code needed")
    let model = companyCourse("Ask a model", lessons: ["5", "6"], needs: "You need an API key")
    let finder = BrandFinder(
      lessons: [agent, site, model, lesson("Email your buyers"), lesson("Press a key")],
      courses: [], topics: [])
    let said = CompanyLessonWords([
      "Email your buyers": says("Make a key next.", "Copy the API key it shows."),
      "Press a key": says("Any key goes on."),
    ])

    let code = finder.matches(words: "no code", saying: said).first
    XCTAssertEqual(code?.id, "Build a site")
    XCTAssertEqual(code?.line, "No code needed")

    let key = finder.matches(words: "api key", saying: said)
    XCTAssertEqual(key.map(\.id), ["Ask a model", "Email your buyers"])
    XCTAssertEqual(key.map(\.line), ["You need an API key", "Copy the API key it shows."])
  }

  func testALessonLeftHalfwayOpensThereForAMonthAndAFinishedOneStartsOver() throws {
    var now = Date(timeIntervalSince1970: 0)
    let left = LeftCompanyLessons(defaults: ownDefaults()) { now }
    let store = makeStore(api: BrandsAPIStub(), left: left)
    let guess = LessonStep(id: "guess", position: 0, content: .hook(try guessHook()))
    let steps =
      [guess] + (1..<4).map { LessonStep(id: String($0), position: $0, content: .unsupported) }
    let open = { [self] in store.play(companyLesson(steps: steps)) }

    XCTAssertEqual(open().index, 0)

    let first = open()
    first.answer(.hookGuess(optionId: "b"), on: guess)
    first.check()
    first.goOn()
    first.goOn()
    first.goBack()

    let back = open()
    XCTAssertEqual(back.index, 1)
    XCTAssertEqual(back.pick(on: guess), "b")
    XCTAssertEqual(back.result(of: guess)?.isCorrect, true)

    now += 31 * 24 * 60 * 60
    XCTAssertEqual(open().index, 0)

    back.goOn()
    XCTAssertEqual(open().index, 2)

    back.goOn()
    back.goBack()
    XCTAssertEqual(open().index, 0)
  }

  func testTheEndOfALessonShowsItsPlaceInTheCourse() {
    let course = companyCourse("Fit a chain", lessons: ["1", "2", "3", "4", "5"])
    let around = { course.lessons(around: $0).map(\.id) }

    XCTAssertEqual(around("1"), ["1", "2", "3"])
    XCTAssertEqual(around("3"), ["2", "3", "4", "5"])
    XCTAssertEqual(around("5"), ["4", "5"])
  }

  func testACourseGoesOnFromTheFirstLessonNotFinishedHere() {
    let course = CompanyCourse(
      id: "c", slug: "c", title: "Fit a chain", line: nil, cover: nil, language: "en",
      chapters: [
        .init(id: "1", title: "", lessons: ["a", "b"].map { .init(id: $0, slug: $0, title: $0) }),
        .init(id: "2", title: "", lessons: [.init(id: "c", slug: "c", title: "c")]),
      ], productID: "p", productName: "p", topicID: nil)
    let finished = FinishedCompanyLessons(defaults: ownDefaults())

    XCTAssertFalse(finished.progress(in: course).isStarted)
    XCTAssertEqual(finished.progress(in: course).next?.id, "a")

    finished.keep("b")
    XCTAssertEqual(finished.progress(in: course).shares, [0.5, 0])
    XCTAssertEqual(finished.progress(in: course).next?.id, "a")

    finished.keep("a")
    finished.keep("c")
    XCTAssertEqual(finished.progress(in: course).shares, [1, 1])
    XCTAssertNil(finished.progress(in: course).next)
  }

  func testCourseSearchKeepsShortNamesAndProgrammingLanguagesDistinct() {
    for (query, match) in [
      ("AI", "Write with AI"), ("Go", "Build servers in Go"), ("car", "Repair a car"),
      ("C++", "Pointers in C++"), ("learn C#", "Classes in C#"),
      ("aftercare", "Aftercare for tattoos"),
    ] {
      let finder = finder(["Rest after a run", "Drawing in C", match])
      XCTAssertEqual(finder.matches(words: query).map(\.id), [match], query)
    }
  }

  func testTopicsNamedAlikeDoNotShareAnAddress() {
    let topics = ["C++", "C plus plus", "文章", "São Paulo", "C#", "C#", "🍎", "Exams"]
      .enumerated().map { BrandTopic(id: String($0.offset), name: $0.element) }
    let courses = topics.map { topic in
      BrandCourse(
        id: topic.id, title: topic.name, line: "", imageURL: nil, lessonCount: 0, productID: "p",
        productName: "", topicID: topic.id)
    }
    let finder = BrandFinder(lessons: [], courses: courses, topics: topics)
    for (index, slug) in [
      "c-plus-plus", "c-plus-plus-2", "文章", "sao-paulo", "c-sharp", "c-sharp-2", "6", "exams",
    ].enumerated() {
      XCTAssertEqual(finder.topicID(for: slug), String(index), slug)
    }
    XCTAssertNil(finder.topicID(for: "start"))
  }

  func testACompanyHearsEachThingOnceAndNothingBeforeTheFirstPress() async throws {
    let api = BrandsAPIStub()
    let store = makeStore(api: api)
    let play = store.play(companyLesson(screens: 3))

    play.leave()
    play.goOn()
    play.goBack()
    play.goOn()
    play.goOn()
    play.openedProduct()
    play.openedProduct()
    play.leave()

    _ = try await waitForTestCondition("The company heard it all") { await api.counted.count == 3 }
    let told = await api.counted
    XCTAssertEqual(told.filter(\.opened).count, 1)
    XCTAssertEqual(told.filter(\.finished).count, 1)
    XCTAssertEqual(told.filter(\.wentOn).count, 1)
    XCTAssertEqual(told.flatMap(\.reached).sorted(), ["0", "1", "2"])
    XCTAssertTrue(store.finishedLessons.contains("lesson"))
  }

  func testCasesAreSortedAsAGuessOnTheDeviceAlone() throws {
    let sort = """
      {"template": "categorize", "prompt": "What does each one need?",
       "check": {"kind": "interaction", "explanation": "The third late one is a habit."},
       "fields": {
         "groups": [{"id": "wait", "label": "Wait", "rule": ""}, {"id": "call", "label": "Call", "rule": ""}],
         "items": [
           {"groupId": "wait", "id": "a", "text": "One day late", "why": "Banks rest."},
           {"groupId": "call", "id": "b", "text": "Late three times", "why": "A note failed."}]}}
      """
    let step = LessonStep(
      id: "sort", position: 0,
      content: .activity(try JSONDecoder().decode(ActivityStepContent.self, from: Data(sort.utf8))))
    let play = makeStore(api: BrandsAPIStub()).play(companyLesson(steps: [step]))

    XCTAssertTrue(play.asks)
    XCTAssertFalse(play.canCheck)

    play.answer(.activity(.assignment(["a": "wait", "b": "wait"])), on: step)
    play.check()

    let result = try XCTUnwrap(play.result(of: step))
    XCTAssertFalse(result.isCorrect)
    XCTAssertTrue(result.isGuess)
    XCTAssertEqual(result.feedback, "The third late one is a habit.")
    XCTAssertEqual(result.expectedPairs, ["a": "wait", "b": "call"])
    XCTAssertFalse(play.asks)
  }

  func testWholeQuestionsFindTheCourseDespiteWordEndingsAndCommonWords() {
    for (language, query, match, other) in [
      ("it", "pulire il paralume", "Pulisci i paralumi di stoffa", "Appendi il lampadario"),
      ("pt", "cartões para comprar", "Compre sem usar o cartão", "Guarde para viajar"),
      ("ko", "복도가 어두워요", "밤에 복도를 밝히기", "전구를 갈기"),
      ("pl", "wymiana żarówek", "Wymieniaj żarówki raz na lata", "Powieś żyrandol"),
    ] {
      let finder = finder([other, match])
      XCTAssertEqual(finder.matches(words: query, language: language).first?.id, match, query)
    }

    let gym = ["Lift at the gym", "Rest at the gym", "Eat before the gym", "Join a gym"]
    let finder = finder(gym)
    XCTAssertEqual(finder.matches(words: "my gym").map(\.id), gym)
    XCTAssertTrue(finder.matches(words: "learn to play the guitar").isEmpty)
  }

  private func finder(_ titles: [String]) -> BrandFinder {
    BrandFinder(lessons: [], courses: titles.map(course), topics: [])
  }

  private func course(_ title: String) -> BrandCourse {
    BrandCourse(
      id: title, title: title, line: title, imageURL: nil, lessonCount: 1, productID: title,
      productName: title, topicID: nil)
  }

  private func lesson(_ slug: String) -> CompanyCourse {
    companyCourse(slug, lessons: [slug])
  }

  private func companyLesson(screens: Int) -> CompanyLesson {
    companyLesson(
      steps: (0..<screens).map { LessonStep(id: String($0), position: $0, content: .unsupported) })
  }

  private func companyLesson(steps: [LessonStep]) -> CompanyLesson {
    CompanyLesson(
      id: "lesson", title: "Fit a chain", steps: steps,
      brand: Brand(id: "bikes", slug: "bikes", name: "bikes", kind: .company),
      course: lesson("chain"), next: nil)
  }

  private func says(_ lines: String..., code: String = "") -> CompanyLessonWords.Said {
    .init(
      lines: lines, words: lines.flatMap(BrandFinder.words).joined(separator: " "),
      code: BrandFinder.words(code).joined(separator: " "))
  }

  private func guessHook() throws -> HookContent {
    let guess = """
      {"variant": "guess", "question": "Which one?", "reveal": "Two.",
       "options": [{"id": "a", "isCorrect": false, "text": "One"},
                   {"id": "b", "isCorrect": true, "text": "Two"}]}
      """
    return try JSONDecoder().decode(HookContent.self, from: Data(guess.utf8))
  }

  private func makeStore(api: BrandsAPIStub, left: LeftCompanyLessons? = nil) -> BrandsStore {
    BrandsStore(
      api: api, language: "en", cache: AppCache(session: .preview(account: .testFixture)),
      finishedLessons: FinishedCompanyLessons(defaults: ownDefaults()),
      leftLessons: left ?? LeftCompanyLessons(defaults: ownDefaults()))
  }
}

private func companyCourse(
  _ slug: String, lessons: [String], line: String? = nil, needs: String? = nil
) -> CompanyCourse {
  CompanyCourse(
    id: slug, slug: slug, title: slug, line: line, needs: needs, cover: nil, language: "en",
    chapters: [
      .init(
        id: slug, title: slug, lessons: lessons.map { .init(id: $0, slug: $0, title: $0) })
    ], productID: slug, productName: slug, topicID: nil)
}

private actor BrandsAPIStub: BrandsAPIClient {
  private static let brands = ["bikes", "paper"].map {
    Brand(id: $0, slug: $0, name: $0, kind: .company)
  }

  /// The addresses looked up.
  private(set) var asked: [String] = []
  private(set) var pageSizes: [Int] = []
  private var following: Set<FollowTarget>
  private(set) var counted: [CompanyLessonVisit.Moment] = []
  private let held: [CompanyCourse]
  private let linked: [String: CompanyCourse]
  private var isOffline = false
  private var seen: Set<FollowTarget> = []

  init(
    following: Set<FollowTarget> = [], held: [CompanyCourse] = [],
    linked: [String: CompanyCourse] = [:]
  ) {
    self.following = following
    self.held = held
    self.linked = linked
  }

  func setIsOffline(_ isOffline: Bool) {
    self.isOffline = isOffline
  }

  func list(
    language: String, query: String?, cursor: String?, limit: Int
  ) async throws -> BrandListPage {
    pageSizes.append(limit)
    guard !isOffline else { throw APIError.network }

    return cursor == nil
      ? BrandListPage(brands: [Self.brands[0]], nextCursor: "2")
      : BrandListPage(brands: Self.brands)
  }

  func profile(slug: String, language: String) async throws -> BrandProfile {
    BrandProfile(
      brand: Self.brands[0], site: nil, links: [], products: [],
      finder: BrandFinder(lessons: held, courses: [], topics: []), hasJobs: false)
  }

  func course(slug: String, brandSlug: String, language: String) async throws -> CompanyCourse {
    asked.append(slug)
    guard !isOffline else { throw APIError.network }
    guard let course = linked[slug] else { throw APIError.notFound }
    return course
  }

  func lesson(at place: CompanyLessonPlace, language: String) async throws -> CompanyLesson {
    throw APIError.notFound
  }

  func lessonWords(slug: String, language: String) async throws -> CompanyLessonWords { .init() }

  func count(
    _ moment: CompanyLessonVisit.Moment, lessonID: String, brandSlug: String, token: String?
  ) async throws {
    counted.append(moment)
  }

  func ask(_ words: String, brandSlug: String, language: String) async throws {}

  func product(slug: String, brandSlug: String, language: String) async throws -> BrandProduct {
    throw APIError.notFound
  }
  func knownLines(token: String, openingID: String) async throws -> Set<String> { [] }

  func jobs(slug: String) async throws -> [BrandJobSummary] { [] }

  func job(slug: String, brandSlug: String, language: String) async throws -> BrandJob {
    throw APIError.notFound
  }

  func followed(token: String, language: String) async throws -> FollowedBrands {
    FollowedBrands(
      following: Self.brands.filter { following.contains(.brand($0.id)) }.map(followed),
      others: Self.brands.filter { !following.contains(.brand($0.id)) }.map {
        ($0, [])
      })
  }

  func news(token: String, language: String) async throws -> FollowedBrand? {
    Self.brands.first { following.contains(.brand($0.id)) && !seen.contains(.brand($0.id)) }.map(
      followed)
  }

  private var hasReadFollow = false
  func follow(token: String, target: FollowTarget) async throws -> BrandFollow {
    defer { hasReadFollow = true }
    return BrandFollow(
      isFollowing: following.contains(target), needsAgreement: hasReadFollow && following.isEmpty)
  }

  func setFollow(token: String, target: FollowTarget, agreed: Bool) async throws -> FollowAnswer {
    guard agreed else { return .agreementNeeded }
    following.insert(target)
    return .saved
  }

  func unfollow(token: String, target: FollowTarget) async throws {
    following.remove(target)
  }

  func sharing(token: String) async throws -> [Brand] { [] }

  func stopSharing(token: String, brandID: Brand.ID) async throws {}

  func markNewsSeen(token: String, target: FollowTarget) async throws {
    seen.insert(target)
  }

  private func followed(_ brand: Brand) -> FollowedBrand {
    FollowedBrand(
      brand: brand, productNames: [], news: .init(title: "Fit the new rack", courseID: nil),
      isNew: !seen.contains(.brand(brand.id)))
  }
}
