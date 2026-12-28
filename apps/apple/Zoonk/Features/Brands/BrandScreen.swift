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
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.horizontalSizeClass) private var size
  @Environment(\.dynamicTypeSize) private var typeSize
  @State private var words = ""
  @State private var composer = MaterialComposer(guestsAttach: true)
  @State private var people = CompanyPeopleVisit()
  @State private var tab: BrandTab
  @State private var filter = BrandCourseFinder.Filter.all
  @State private var expanded = false

  let profile: BrandProfile
  private var brand: Brand { profile.brand }
  private var finder: BrandCourseFinder { profile.finder }
  private var asking: Bool {
    !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !composer.items.isEmpty
  }
  private var hasTopics: Bool { finder.hasStart || !finder.topics.isEmpty }
  private var folded: Bool { size == .compact && hasTopics && !expanded && !asking }

  init(profile: BrandProfile, tab: BrandTab, topic: String?) {
    _filter = State(initialValue: profile.finder.filter(for: topic))
    self.profile = profile
    _tab = State(initialValue: tab)
  }

  var body: some View {
    ProfileColumns {
      Section {
        ProfileHeading(name: brand.name, verified: brand.isVerified, line: brand.line) {
          CompanyMark(brand, size: 52)
        } facts: {
          FlowLayout(
            spacing: brand.kind == .zoonk || typeSize.isAccessibilitySize ? 12 : 0,
            rowSpacing: typeSize.isAccessibilitySize ? 8 : 0
          ) {
            if let domain = brand.domain, let url = URL(string: "https://\(domain)") {
              ProfileWebsite(url: url)
            }
            SocialLinks(links: profile.links)
            if brand.kind == .zoonk {
              Text(
                "Courses by Zoonk", tableName: "Brands",
                comment: "The company has no part in these courses.")
              if let url = ProfileEmpty.claimURL {
                Link(destination: url) {
                  Text(
                    "Is this your company?", tableName: "Brands",
                    comment: "Opens how to claim the page."
                  ).frame(minHeight: minimumRowHeight)
                }
              }
            }
          }
        }
      }
      .sectionSpacing(12)
      Section {
        ProfileTabs(name: brand.name, tab: $tab) {
          Text("Courses", tableName: "Brands").tag(BrandTab.courses)
          Text("Products", tableName: "Brands", comment: "What a company makes.").tag(
            BrandTab.products)
          Text("Jobs", tableName: "Brands").tag(BrandTab.jobs)
          Text("People", tableName: "Brands", comment: "People at a company.").tag(BrandTab.people)
        }
      }
      .sectionSpacing(20)
      if tab == .courses { controls }
    } details: {
      switch tab {
      case .courses: courses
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
                DirectoryCard(brand: brand, product: product, markSize: 64)
              }.listRowSeparator(.hidden)
            }
          }
        }
      case .jobs: CompanyJobs(brand: brand)
      case .people: CompanyPeople(visit: people, brand: brand)
      }
    }
    .onVisitEnd { people.next.leave() }
    .toolbar { ProfileActions(brand: brand, site: profile.site) }
    .loads(tab == .jobs ? [store.jobs(brandSlug: brand.slug)] : [], refreshable: false)
    .onDisappear { composer.leave() }
  }

  private var controls: some View {
    Section {
      if !folded {
        CompanyBox(words: $words, composer: composer, send: send)
          .onChange(of: expanded, initial: true) {
            if expanded { composer.focus = .words }
          }
      }
      if hasTopics {
        HStack(spacing: 8) {
          if folded {
            Button {
              expanded = true
            } label: {
              Label {
                Text("Search", tableName: "Brands", comment: "Open course search.")
              } icon: {
                Image(systemName: "magnifyingglass")
              }
            }.labelStyle(.iconOnly).buttonStyle(.outline)
          }
          HorizontalScroll {
            HStack(spacing: 8) {
              topic(
                .all,
                Text(
                  "All", tableName: "Brands",
                  comment: "[catalog-filter] All courses, before the topics."))
              if finder.hasStart {
                topic(
                  .start,
                  Text(
                    "Start here", tableName: "Brands", comment: "How to use the products, in order."
                  ))
              }
              ForEach(finder.topics) { item in topic(.topic(item.id), Text(verbatim: item.name)) }
            }
          }.scrollIndicators(.hidden)
        }.listRowSeparator(.hidden).rowInsets(.all, 0)
      }
    }.sectionSpacing(12)
  }

  @ViewBuilder private var courses: some View {
    let shown = finder.matches(filter, words: words, language: OnboardingAPI.language)
    if shown.isEmpty && words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      ProfileEmpty(
        icon: "book",
        title: Text("No courses yet", tableName: "Brands", comment: "A brand without courses."))
    } else {
      Section {
        ForEach(shown) { match in
          BrandCourseRow(course: match.course, company: brand, group: match.group, step: match.step)
        }
        if shown.isEmpty {
          Text(
            "No course on this yet.", tableName: "Brands",
            comment: "No courses match the words in the field."
          ).typeStyle(.body).foregroundStyle(.mutedForeground).listRowSeparator(.hidden)
        }
      }
    }
  }

  private func topic(_ choice: BrandCourseFinder.Filter, _ label: Text) -> some View {
    ToggleChip(isOn: (words.isEmpty ? filter : .all) == choice, kind: .one) {
      words = ""
      filter = choice
    } label: {
      label
    }
  }

  private func send(_ typed: String, _ files: [BrandRequest.File]) {
    if brand.kind == .company {
      router.open(.ask(.send(brandSlug: brand.slug, words: typed, files: files)))
    } else {
      router.startGoal(SentGoal(words: typed, material: composer.items), onboarding: onboarding)
    }
    words = ""
    composer.clear()
  }
}
