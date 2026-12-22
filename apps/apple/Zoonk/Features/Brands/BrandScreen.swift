import SwiftUI

/// Main's page of one brand: its question over the box that answers it, and the courses about what
/// it makes.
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
        .listRowSeparator(.hidden)
        .listBlock()
      }

      if brand.kind == .company {
        CompanyBox(
          words: $goal.words, composer: composer, example: example, notesFreeStart: startsFree
        ) { words, files in
          router.open(.ask(.send(brandSlug: brand.slug, words: words, files: files)))
          goal.words = ""
          composer.clear()
        }
      } else {
        GoalStartEntry(
          part: .box, goal: $goal,
          example: LocalizedStringResource(String.LocalizationValue(example)),
          note: Text(
            "Made by Zoonk, not by \(brand.name).", tableName: "Brands",
            comment:
              "Under the box on the page of a brand that didn't make it. The value is the company's name."
          ))
      }

      if !profile.courses.isEmpty {
        Section {
          ForEach(profile.courses) { course in
            PageLink(route: .course(courseId: course.id, title: course.title)) {
              ListRow(Text(verbatim: course.title))
            }
          }
        } header: {
          SectionTitle(Text("Courses", tableName: "Brands"))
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
          SectionTitle(Text("Jobs", tableName: "Brands"))
        }
      }

    }
    .lonePage()
    .loads(
      brand.kind == .company
        ? [store.followState(id: brand.id), store.jobs(brandSlug: brand.slug)]
        : [store.followState(id: brand.id)],
      refreshable: false
    )
    // Files on their way keep going under what the box opened.
    .onDisappear { composer.leave() }
  }

  private var startsFree: Bool {
    session.state.isSignedOut || learner.summary.value?.identity.isAnonymous == true
  }

  /// What the page is about: a brand Zoonk wrote about is known by something it makes.
  private var subject: String {
    brand.kind == .zoonk ? profile.productNames.first ?? brand.name : brand.name
  }

  private var question: String {
    profile.question
      ?? String(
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
