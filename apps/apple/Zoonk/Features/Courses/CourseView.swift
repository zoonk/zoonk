import SwiftUI

struct CourseView: View {
  @Environment(CourseCatalogStore.self) private var catalog
  @State private var isFeedbackPresented = false

  let course: CourseReference

  var body: some View {
    Group {
      switch catalog.course(id: course.id).state {
      case .idle, .loading:
        PageLoading()
          .accessibilityLabel(
            Text(
              "Loading course", tableName: "Courses",
              comment: "Accessibility status while a course loads."))
      case .loaded(let detail):
        CourseLandingList(detail: detail)
          .onAppear {
            UsageAnalytics.track(.publicPageViewed(contentID: course.id, page: .course))
          }
      case .empty:
        CourseDetailEmptyView()
      case .failed(let failure):
        CatalogFailureRecoveryView(context: .course, failure: failure) {
          await catalog.course(id: course.id).refresh()
        }
      }
    }
    .loads(catalog.course(id: course.id))
    .toolbar {
      CatalogOptionsMenu(
        label: LocalizedStringResource(
          "Course options", table: "Courses", comment: "The course page's menu of options"),
        showFeedback: { isFeedbackPresented = true })
    }
    .feedbackSheet(
      isPresented: $isFeedbackPresented,
      context: FeedbackContext(contentID: course.id, contentKind: .course))
  }
}

private struct CourseLandingList: View {
  @Environment(CourseCatalogStore.self) private var catalog
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session

  let detail: CourseDetail

  @State private var outline = CourseOutlineDisclosures()

  var body: some View {
    PaneSplit {
      ZoonkList {
        pitch(beside: true)
      }
    } secondary: {
      ZoonkList {
        preview(beside: true)
        contents
      }
    } single: {
      ZoonkList {
        pitch(beside: false)
        contents
        CourseClosingSection(courseID: detail.course.id, goal: goal)
      }
    }
    .catalogGoalSwitch()
  }

  @ViewBuilder
  private func preview(beside: Bool) -> some View {
    if let lesson = detail.course.tryLesson {
      TryLessonSection(lesson: lesson, beside: beside)
    }
  }

  @ViewBuilder
  private func pitch(beside: Bool) -> some View {
    if let edition = detail.course.edition(in: catalog.language) {
      EditionNotice(edition: edition)
    }

    CourseHeroSection(detail: detail, beside: beside)

    if !beside { preview(beside: false) }
  }

  @ViewBuilder
  private var contents: some View {
    let example = detail.course.examplePlan

    CourseFitSections(landingPage: detail.course.landingPage)

    CourseOutlineSections(
      detail: detail, example: example, lead: outlineLead,
      learner: OutlineLearner(
        signedIn: !session.state.isSignedOut, summary: learner.summary.state,
        courseID: detail.course.id),
      disclosures: $outline)
  }

  /// The learner's goal that follows this course. Its page offers "Continue your plan" then, since
  /// starting it again would only lead back to that goal.
  private var goal: LearnerGoal? {
    learner.summary.value?.goals.first { $0.opens(for: detail.course.id) }
  }

  private var outlineLead: String? {
    guard let promise = catalogText(detail.course.landingPage?.valueProposition),
      let description = catalogText(detail.course.description), promise != description
    else { return nil }
    return description
  }
}

private struct EditionNotice: View {
  @Environment(AppRouter.self) private var router

  let edition: CourseEdition

  var body: some View {
    Section {
      Button {
        router.push(CourseDestination.course(CourseReference(id: edition.id, title: edition.title)))
      } label: {
        ListRow(
          Text(
            "This course is also in \(Locale.appLanguage.languageName(edition.language)).",
            tableName: "Courses",
            comment:
              "Links a course page in another language to its edition in the reader's. The language is that edition's"
          ),
          titleStyle: .body
        ) {
          RowSymbol("character.bubble")
            .foregroundStyle(.mutedForeground)
        }
        .disclosureChevron()
      }
      .buttonStyle(CardRowStyle())
      .cardRowInList()
    }
  }
}

extension CourseRelease {
  func label(title: String? = nil) -> String {
    if isPinned && title == name {
      return String(
        localized: "This version only", table: "Courses",
        comment: "The course teaches only the version named in its title.")
    }
    if isPinned {
      return String(
        localized: "Stays on \(name)", table: "Courses",
        comment: "This course stays on a specific product version.")
    }
    return String(
      localized: "Written for \(name)", table: "Courses",
      comment: "The version of the product this course teaches.")
  }
}

private struct CourseHeroSection: View {

  let detail: CourseDetail
  let beside: Bool

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        HStack(spacing: 12) {
          CourseMark(detail.course)
          if let release = detail.course.release {
            Text(release.label(title: detail.course.title))
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }

        if let subject = detail.course.subject {
          CourseSubjectLabel(subject: subject)
        }

        HeroTitle(detail.course.title)

        if let promise {
          Text(promise)
            .typeStyle(.lead)
            .foregroundStyle(.mutedForeground)
        }

        if detail.course.contentCountry != nil || detail.course.audience == "practitioner" {
          ContentCountryFacts(
            country: detail.course.contentCountry,
            forProfessionals: detail.course.audience == "practitioner")
        }

        PlanLine(
          start: .lessons(detail.chapters.reduce(0) { $0 + ($1.lessonCount ?? $1.lessons.count) }))

        CatalogStartActions(
          courseID: detail.course.id,
          tryLessonID: beside ? nil : detail.course.tryLesson?.lessonId
        )
        .padding(.top, 4)
      }
    }
  }

  private var promise: String? {
    catalogText(detail.course.landingPage?.valueProposition)
      ?? catalogText(detail.course.description)
  }
}

/// "For professionals · Content country: Portugal" after its mark, as the plan line under it is
/// drawn: one mark size and one text edge. On one line when it fits, else one fact a line, so a
/// value never wraps away from its label.
private struct ContentCountryFacts: View {
  let country: ContentCountry?
  let forProfessionals: Bool

  var body: some View {
    CourseHeroLine(
      symbol: forProfessionals ? AudienceWords.symbol(.practitioner) : "mappin"
    ) {
      FactSegments(facts: facts)
    }
  }

  private var facts: [FactSegments.Fact] {
    [
      forProfessionals
        ? FactSegments.Fact(text: AudienceWords.name(.practitioner), face: .sans) : nil,
      country.map { FactSegments.Fact(text: contentCountryLine($0.name)) },
    ].compactMap(\.self)
  }
}

/// A fact under a course's lead, after its mark in the mark column.
struct CourseHeroLine<Content: View>: View {
  let symbol: String
  @ViewBuilder let content: Content

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: symbol)
        .markColumn()
        .accessibilityHidden(true)

      content
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }
}

private func contentCountryLine(_ name: String) -> String {
  String(
    localized: "Content country: \(name)", table: "Courses",
    comment:
      "{country} is a country's name. It always follows the colon, so it never needs an article or a case."
  )
}

struct PlanLine: View {
  enum Start {
    case chapter, course
    case lessons(Int)
  }

  let start: Start

  var body: some View {
    CourseHeroLine(symbol: "map") {
      switch start {
      case .chapter:
        Text(
          "We build you a study plan that starts at this chapter, a few lessons at a time.",
          tableName: "Courses")
      case .lessons(let count) where count > 0:
        Text(
          "\(count) lessons, starting at your level", tableName: "Courses",
          comment: "How many lessons the course offers, starting at the learner's level")
      case .course, .lessons:
        Text(
          "A plan of short lessons, starting at your level", tableName: "Courses",
          comment: "Course start when there is no lesson count")
      }
    }
  }
}

private struct CourseFitSections: View {
  let landingPage: CourseLandingPage?

  var body: some View {
    if let audience = landingPage?.audience, !audience.isEmpty {
      Section {
        ForEach(audience, id: \.self) { line in
          Text(line)
            .layoutPart(.label, text: Text(line))
        }
      } header: {
        SectionTitle(
          Text("Who it’s for", tableName: "Courses", comment: "Header of who a course is for"),
          role: .section)
      }
    }

    if let outcomes = landingPage?.outcomes, !outcomes.isEmpty {
      Section {
        ForEach(outcomes, id: \.self) { line in
          CheckLine(text: line)
        }
      } header: {
        SectionTitle(
          Text(
            "What you’ll be able to do", tableName: "Courses",
            comment: "Header of what a course makes someone able to do"), role: .section)
      }
    }
  }
}

struct CheckLine<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: "checkmark")
        .foregroundStyle(.mutedForeground)
        .markColumn()
        .layoutPart(.mark)
        .accessibilityHidden(true)

      content
        .layoutPart(.label)
    }
  }
}

extension CheckLine where Content == Text {
  init(text: String) {
    self.init { Text(text) }
  }
}

private struct CourseClosingSection: View {
  let courseID: String
  let goal: LearnerGoal?

  var body: some View {
    if goal != nil {
      CatalogClosing(
        title: Text(
          "Your plan follows this course", tableName: "Courses",
          comment: "A course page's last call for a learner whose goal follows the course")
      ) {
        EmptyView()
      } start: {
        CatalogStartActions(courseID: courseID, tryLessonID: nil)
      }
    } else {
      CatalogClosing(
        title: Text(
          "Start today, at your level", tableName: "Courses", comment: "A course page's last call")
      ) {
        Text(
          "A few quick questions, then your plan and your first lesson.", tableName: "Courses",
          comment: "Under a course page's last call")
      } start: {
        CatalogStartActions(courseID: courseID, tryLessonID: nil)
      }
    }
  }
}

/// A catalog page's last call: its heading, a quiet line under it, then the ways to start.
struct CatalogClosing<Line: View, Start: View>: View {
  let title: Text
  @ViewBuilder let line: Line
  @ViewBuilder let start: Start

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        title
          .typeStyle(.section)
          .layoutBlock(.heading, text: title)
          .accessibilityAddTraits(.isHeader)

        line
          .foregroundStyle(.mutedForeground)

        start
          .padding(.top, 8)
      }
    }
  }
}

private struct CourseDetailEmptyView: View {
  var body: some View {
    StateMessage {
      Label {
        Text(
          "Course unavailable",
          tableName: "Courses",
          comment: "Title when a course cannot be loaded.")
      } icon: {
        Image(systemName: "book.closed")
      }
    } description: {
      Text(
        "Please return to the catalog and choose another course.",
        tableName: "Courses",
        comment: "Guidance when a course request returns no content.")
    }
    .lonePage()
  }
}
