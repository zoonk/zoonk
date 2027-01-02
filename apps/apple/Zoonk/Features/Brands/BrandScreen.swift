import SwiftUI

struct BrandScreen: View {
  @Environment(BrandsStore.self) private var store
  @State private var visit = FollowVisit()

  let slug: String
  var tab: BrandTab = .courses
  var topic: String?

  var body: some View {
    let profile = store.profile(slug: slug)
    let name = store.known(slug: slug)?.name

    Group {
      switch profile.state {
      case .loaded(let profile):
        BrandPage(profile: profile, tab: tab, topic: topic)
      case .failed(.notFound), .empty:
        NotFoundView()
      case .failed:
        BrandPageFailure { await profile.refresh() }
      case .idle, .loading:
        PageLoading()
      }
    }
    .loads(profile)
    .followVisit(visit)
    .barTitleAfterHero(name ?? "")

  }
}

private struct BrandPage: View {
  @Environment(BrandsStore.self) private var store
  @State private var words = ""
  @State private var isSearching = false
  @State private var ask = CompanyAsk()
  @State private var people = CompanyPeopleVisit()
  @State private var tab: BrandTab
  /// The open topic, or nil for everything.
  @State private var topicID: BrandTopic.ID?

  let profile: BrandProfile
  private var brand: Brand { profile.brand }
  private var finder: BrandFinder { profile.finder }
  private var typed: String { words.trimmingCharacters(in: .whitespacesAndNewlines) }

  private var website: String? {
    tab == .courses && finder.isEmpty && !profile.products.isEmpty ? brand.domain : nil
  }

  init(profile: BrandProfile, tab: BrandTab, topic: String?) {
    _topicID = State(initialValue: topic.flatMap(profile.finder.topicID(for:)))
    self.profile = profile
    _tab = State(initialValue: tab)
  }

  var body: some View {
    ProfileColumns {
      Section {
        ProfileHeading(name: brand.name, verified: brand.isVerified, line: brand.line) {
          CompanyMark(brand, size: $0 ? 80 : 52)
        } facts: {
          if let domain = brand.domain, let url = URL(string: "https://\(domain)") {
            ProfileWebsite(url: url)
          }
          // One we have no mark for would be a second globe that says nothing.
          SocialLinks(links: profile.links.filter { SocialLinks.network($0) != nil })
          if brand.kind == .zoonk {
            ProfileFact(icon: Image(.zoonkMark)) {
              Text(
                "Courses by Zoonk", tableName: "Brands",
                comment: "The company has no part in these courses.")
            }
            if let url = URL(string: "https://brands.zoonk.com") {
              Link(destination: url) {
                Text(
                  "Is this your company?", tableName: "Brands",
                  comment: "[claim-company] Opens how to claim the page."
                ).softLink().contentShape(NearestHitArea())
              }
            }
          }
        }
        ProfileTabs(name: brand.name, tab: $tab) {
          BrandWords.courses.tag(BrandTab.courses)
          Text("Products", tableName: "Brands", comment: "What a company makes.").tag(
            BrandTab.products)
          Text("Jobs", tableName: "Brands").tag(BrandTab.jobs)
          Text("People", tableName: "Brands", comment: "[profiles] People at a company.").tag(
            BrandTab.people)
        }
      }
      .sectionSpacing(20)
      if tab == .courses, finder.isLong { controls }
    } details: {
      switch tab {
      case .courses: lessons
      case .products:
        if profile.products.isEmpty {
          ProfileEmpty(
            icon: "shippingbox",
            title: Text(
              "No products yet", tableName: "Brands", comment: "A brand with no products."))
        } else {
          Section {
            ForEach(profile.products) { product in
              PageLink(route: .product(slug: product.slug, brandSlug: brand.slug)) {
                DirectoryCard(
                  brand: brand, product: product, markSize: 64,
                  hasMark: profile.products.contains { $0.imageURL != nil })
              }.listRowSeparator(.hidden)
            }
          }
        }
      case .jobs: CompanyJobs(brand: brand)
      case .people: CompanyPeople(visit: people, brand: brand)
      }
    }
    .modifier(WebsiteBar(website: website))
    .onVisitEnd {
      people.next.leave()
      ask.leave()
    }
    .toolbar { ProfileActions(brand: brand, site: profile.site) }
    .loads(
      (tab == .jobs ? [store.jobs(brandSlug: brand.slug)] : [])
        + (isSearching && brand.kind == .company
          ? [store.lessonWords(brandSlug: brand.slug)] : []),
      refreshable: false)
  }

  private var controls: some View {
    Section {
      BrandFinderField(words: $words) { isSearching = true }

      if !finder.topics.isEmpty {
        HorizontalScroll {
          HStack(spacing: 8) {
            topic(
              nil,
              Text(
                "All", tableName: "Brands",
                comment:
                  "[catalog-filter] The first in a row of topics over a company's courses: shows every course."
              ))
            ForEach(finder.topics) { item in topic(item.id, Text(verbatim: item.name)) }
          }
        }
        .scrollIndicators(.hidden)
        .listRowSeparator(.hidden)
        .rowInsets(.all, 0)
      }
    }
    .sectionSpacing(12)
  }

  @ViewBuilder private var lessons: some View {
    let said = store.lessonWords(brandSlug: brand.slug)
    let found =
      typed.isEmpty
      ? []
      : finder.matches(
        words: typed, saying: said.value ?? .init(), language: OnboardingAPI.language)
    let isRead = brand.kind != .company || said.value != nil || said.lastReadFailed

    if !typed.isEmpty, found.isEmpty, isRead { nothingFound }

    if !found.isEmpty {
      FoundLessons(lessons: found, brand: brand)
    } else if typed.isEmpty, let topicID {
      FoundLessons(lessons: finder.lessons(on: topicID).map { .init(lesson: $0) }, brand: brand)
    } else if !finder.isEmpty {
      BrandLessonList(finder: finder, brand: brand)
    } else if profile.products.isEmpty {
      NoLessons()
    } else {
      ProductPictures(products: profile.products, brandSlug: brand.slug)
    }

    // A long page has a field at its top already, which sends what nobody finds.
    if brand.kind == .company ? !finder.isLong : typed.isEmpty {
      AskSection(ask: ask, brand: brand)
    }
  }

  private var nothingFound: some View {
    Section {
      Text(
        "No lesson on this yet.", tableName: "Brands",
        comment:
          "Under the search field on a company's page, when none of its lessons is about what someone typed. The button under it sends their words to the company."
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .listRowSeparator(.hidden)
      .accessibilityAddTraits(.updatesFrequently)

      if brand.kind == .company {
        SendToCompany(ask: ask, brand: brand, words: words)
      } else {
        StartOnZoonk(words: words)
      }
    }
  }

  private func topic(_ id: BrandTopic.ID?, _ label: Text) -> some View {
    ToggleChip(isOn: typed.isEmpty && topicID == id, kind: .one) {
      words = ""
      topicID = id
    } label: {
      label
    }
  }
}

private struct WebsiteBar: ViewModifier {
  @Environment(\.openURL) private var openURL

  let website: String?

  func body(content: Content) -> some View {
    // A bar with nothing in it would still draw its line over the tab bar.
    if let website, let url = URL(string: "https://\(website)") {
      content.bottomBar {
        Button {
          openURL(url)
        } label: {
          Text(
            "Visit \(website)", tableName: "Brands",
            comment:
              "The main button on the page of a company that teaches nothing yet: opens its own website. The value is like “acme.com”."
          )
        }
        .buttonStyle(.mainAction)
      }
    } else {
      content
    }
  }
}

private struct BrandFinderField: View {
  @Binding var words: String
  let onFocus: () -> Void
  @FocusState private var isFocused: Bool

  var body: some View {
    HStack(spacing: 10) {
      Image(systemName: "magnifyingglass")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      LabeledTextField(text: $words, prompt: BrandWords.wanted) { BrandWords.wanted }
        .submitLabel(.search)
        .focused($isFocused)
    }
    .typeStyle(.body)
    .fieldBorder(isFocused: isFocused)
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .onChange(of: isFocused) { if isFocused { onFocus() } }
    // Typing brings the field up, so what it finds shows over the keyboard.
    .modifier(RevealFocusedField(isFocused: isFocused, anchor: .top))
    .listRowSeparator(.hidden)
  }
}
