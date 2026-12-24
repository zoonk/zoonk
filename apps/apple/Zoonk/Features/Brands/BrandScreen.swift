import SwiftUI

/// Main's page of one brand: a company's own courses and its box, or, for a brand Zoonk wrote about,
/// a goal of the person's own and the courses about what it makes.
struct BrandScreen: View {
  @Environment(BrandsStore.self) private var store
  @State private var visit = FollowVisit()

  let slug: String

  var body: some View {
    let profile = store.profile(slug: slug)
    let name = store.known(slug: slug)?.name

    Group {
      switch profile.state {
      case .loaded(let profile):
        BrandPage(profile: profile)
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
    .visitorLogIn()
  }
}

private struct BrandPage: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @State private var goal = SentGoal(words: "")
  @State private var composer = MaterialComposer(guestsAttach: true)

  let profile: BrandProfile

  private var brand: Brand { profile.brand }

  var body: some View {
    ZoonkList {
      Section {
        Group {
          if brand.kind == .zoonk {
            questionHeader
          } else {
            companyHeader
          }
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      BrandCourseSections(profile: profile)

      if brand.kind == .company {
        CompanyBox(
          title: profile.ownCourses.isEmpty ? nil : Self.boxTitle, words: $goal.words,
          composer: composer, example: example, notesFreeStart: startsFree
        ) { words, files in
          router.open(.ask(.send(brandSlug: brand.slug, words: words, files: files)))
          goal.words = ""
          composer.clear()
        }
      } else {
        GoalStartEntry(
          part: .box, goal: $goal,
          example: LocalizedStringResource(String.LocalizationValue(example)),
          note: brand.madeByNote)
      }

      if !profile.courses.isEmpty {
        Section {
          ForEach(profile.courses) { course in
            PageLink(route: .course(courseId: course.id, title: course.title)) {
              ListRow(Text(verbatim: course.title))
            }
          }
        } header: {
          SectionTitle(Text("Courses", tableName: "Brands"), role: .section)
        }
      }

      if let jobs = store.jobs(brandSlug: brand.slug).value {
        Section {
          ForEach(jobs) { job in
            PageLink(route: .job(slug: job.slug, brandSlug: brand.slug)) {
              ListRow(
                Text(verbatim: job.title), description: job.place.map { Text(verbatim: $0) })
            }
          }
        } header: {
          SectionTitle(Text("Jobs", tableName: "Brands"), role: .section)
        }
      }

    }
    .lonePage()
    .loads(
      brand.kind == .zoonk
        ? [store.followState(id: brand.id)]
        : [store.followState(id: brand.id), store.jobs(brandSlug: brand.slug)],
      refreshable: false
    )
    // Files on their way keep going under what the box opened.
    .onDisappear { composer.leave() }
  }

  private static let boxTitle = Text(
    "Something else in mind?", tableName: "Brands",
    comment:
      "Under a company's courses, over a box where someone writes what they want to do instead.")

  /// Whose page it is and what it offers, with Follow by the name.
  private var companyHeader: some View {
    VStack(alignment: .leading, spacing: 16) {
      HStack {
        CompanyMark(brand, size: 56)
        Spacer(minLength: 12)
        FollowButton(brand: brand)
      }

      VStack(alignment: .leading, spacing: 8) {
        HeroTitle(brand.name)

        if let line = brand.line {
          Text(verbatim: line)
            .typeStyle(.lead)
            .foregroundStyle(.mutedForeground)
            .fixedSize(horizontal: false, vertical: true)
        }
      }
    }
  }

  private var questionHeader: some View {
    VStack(alignment: .leading, spacing: 20) {
      AccessibilityStack(spacing: 12) {
        HStack(spacing: 12) {
          CompanyMark(brand)

          Text(verbatim: brand.name)
            .typeStyle(.rowTitle.weight(.semibold))
            .foregroundStyle(Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)
            // The list sizes the stacked row short at accessibility sizes and cuts the name.
            .fixedSize(horizontal: false, vertical: true)
        }

        FollowButton(brand: brand)
      }

      HeroTitle(question)
    }
  }

  private var startsFree: Bool {
    session.state.isSignedOut || learner.summary.value?.identity.isAnonymous == true
  }

  /// What the page is about: a brand Zoonk wrote about is known by something it makes.
  private var subject: String {
    brand.kind == .zoonk ? profile.productNames.first ?? brand.name : brand.name
  }

  private var question: String {
    String(
      localized: "What do you want to do with \(subject)?", table: "Brands",
      comment:
        "The question on a brand's page. The value is the brand or something it makes, like “Lumen One”."
    )
  }

  private var example: String {
    profile.example
      ?? String(
        localized: "get started with \(subject)", table: "Brands",
        comment:
          "The gray example after “I want to” in the box on a brand's page. The value is something it makes, like “Lumen One”."
      )
  }
}
