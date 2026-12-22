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
        PageLoadFailure {
          Label {
            Text(
              "This page didn’t load", tableName: "Brands", comment: "One brand's page didn't load")
          } icon: {
            Image(systemName: "wifi.exclamationmark")
          }
        } description: {
          Text("Check your connection and try again.", tableName: "Brands")
        } retry: {
          await profile.refresh()
        }
      case .idle, .loading:
        PageLoading()
      }
    }
    .loads(profile)
    .followVisit(visit)
    .barTitleAfterHero(name ?? String(localized: AppTab.brands.title))
    .visitorLogIn()
  }
}

private struct BrandPage: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @State private var goal = SentGoal(words: "")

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
            }

            FollowButton(brand: brand)
          }

          HeroTitle(question)
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      if brand.kind == .company {
        GoalEntrySections(
          words: $goal.words, showsLessons: false, notesFreeStart: startsFree,
          example: goalExample
        ) { words in
          router.open(.ask(.send(brandSlug: brand.slug, words: words)))
        }
      } else {
        GoalStartEntry(
          part: .box, goal: $goal, example: goalExample,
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

      if brand.kind == .zoonk {
        BrandClaim(name: brand.name)
      }
    }
    .lonePage()
    .loads(store.followState(id: brand.id), refreshable: false)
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

  private var goalExample: LocalizedStringResource {
    LocalizedStringResource(String.LocalizationValue(example))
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

/// For someone who works there: the page can be theirs. It opens in the browser, since a company
/// makes and manages its page on the web.
private struct BrandClaim: View {
  @Environment(\.openURL) private var openURL

  let name: String

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        let title = Text(
          "Work at \(name)?", tableName: "Brands",
          comment:
            "On the page of a brand Zoonk wrote about, to someone who works at that company. The value is its name."
        )

        title
          .typeStyle(.section)
          .layoutBlock(.heading, text: title)
          .accessibilityAddTraits(.isHeader)

        Text(
          "Make this page yours.", tableName: "Brands",
          comment: "Under “Work at Lumen?”, to someone who works at that company."
        )
        .foregroundStyle(.mutedForeground)

        Button {
          openURL(AccountLinks.brands)
        } label: {
          Text(
            "Zoonk for brands", tableName: "Brands",
            comment:
              "Opens Zoonk's site for companies that want a page where their customers learn. “Zoonk” is our name."
          )
        }
        .buttonStyle(.outline)
        .padding(.top, 8)
      }
    }
  }
}
