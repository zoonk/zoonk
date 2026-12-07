import SwiftUI

struct CourseView: View {
  @Environment(CourseCatalogStore.self) private var catalog
  @State private var isFeedbackPresented = false

  let course: CourseReference

  var body: some View {
    Group {
      switch catalog.course(id: course.id).state {
      case .idle, .loading:
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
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
        pitch
      }
    } secondary: {
      ZoonkList {
        contents
      }
    } single: {
      ZoonkList {
        pitch
        contents
      }
    }
    .catalogGoalSwitch()
  }

  @ViewBuilder
  private var pitch: some View {
    let example = detail.course.examplePlan

    if let edition = detail.course.edition(in: catalog.language) {
      EditionNotice(edition: edition)
    }

    CourseHeroSection(detail: detail, exam: example?.exam, goal: goal)

    if let pace = example?.pace, case .toEnd(let weeks, let firstDay) = pace.estimate.reach {
      CoursePlanSections(
        chapters: detail.chapters, firstDay: firstDay, minutes: pace.minutes, weeks: weeks)
    }
  }

  @ViewBuilder
  private var contents: some View {
    let example = detail.course.examplePlan

    CourseFitSections(landingPage: detail.course.landingPage)

    CourseOutlineSections(
      detail: detail, estimate: example?.pace?.estimate, lead: outlineLead,
      learner: OutlineLearner(
        signedIn: session.authenticatedSession != nil, summary: learner.summary.state,
        courseID: detail.course.id),
      disclosures: $outline)

    CourseClosingSection(courseID: detail.course.id, goal: goal)
  }

  /// The learner's goal that follows this course. Its page offers "Continue your plan" then, since
  /// starting it again would only lead back to that goal.
  private var goal: LearnerGoal? {
    learner.summary.value?.goals.first { $0.opens(for: detail.course.id) }
  }

  private var outlineLead: String? {
    detail.course.landingPage == nil ? nil : catalogText(detail.course.description)
  }
}

private struct EditionNotice: View {
  let edition: CourseEdition

  var body: some View {
    Section {
      NavigationLink(
        value: CourseDestination.course(CourseReference(id: edition.id, title: edition.title))
      ) {
        Label {
          Text(
            "This course is also available in your language.", tableName: "Courses",
            comment: "Links a course page in another language to its edition in the reader's"
          )
          .layoutPart(.label)
        } icon: {
          Image(systemName: "translate")
            .layoutPart(.mark)
        }
      }
    }
  }
}

private struct CourseHeroSection: View {

  let detail: CourseDetail
  let exam: CoursePlanExample.Exam?
  let goal: LearnerGoal?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        CourseMark(detail.course)

        if let subject = detail.course.subject {
          CourseSubjectLabel(subject: subject)
        }

        HeroTitle(detail.course.title)

        if let exam {
          CourseExamDates(exam: exam)
        }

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

        PlanLine(start: exam == nil ? .course : .examCourse)

        CatalogStartActions(
          courseID: detail.course.id, goal: goal, tryLessonID: detail.course.tryLessonID
        )
        .padding(.top, 4)
      }
      .listRowBackground(Color.clear)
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

private struct CourseExamDates: View {
  let exam: CoursePlanExample.Exam

  var body: some View {
    Group {
      if exam.estimated {
        Text(
          "Exam around \(dates)\u{00A0}· \(daysLeft)", tableName: "Courses",
          comment: "An exam course's estimated next sitting: its days, then how long until it")
      } else {
        Text(
          "Exam on \(dates)\u{00A0}· \(daysLeft)", tableName: "Courses",
          comment: "An exam course's next sitting: its days, then how long until it")
      }
    }
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
  }

  private var dates: String {
    let today = PlanDate.today()
    return exam.days.map { PlanDate.text($0, today: today) }.formatted(.list(type: .and))
  }

  private var daysLeft: String {
    if exam.daysLeft == 0 {
      return String(
        localized: "today", table: "Courses", comment: "An exam's sitting is today, after its days")
    }

    return exam.estimated
      ? String(
        localized: "about \(exam.daysLeft) days left", table: "Courses",
        locale: .appLanguage, comment: "How long until an exam's estimated sitting")
      : String(
        localized: "\(exam.daysLeft) days left", table: "Courses",
        locale: .appLanguage, comment: "How long until an exam's sitting")
  }
}

struct PlanLine: View {
  enum Start {
    case chapter, course, examCourse
  }

  let start: Start

  var body: some View {
    CourseHeroLine(symbol: "map") {
      switch start {
      case .chapter:
        Text(
          "We build you a study plan for each day. It fits your time and starts at this chapter.",
          tableName: "Courses")
      case .course:
        Text(
          "We build you a study plan for each day. It fits your time and starts from what you already know.",
          tableName: "Courses")
      case .examCourse:
        Text(
          "We build you a study plan for each day until your exam. It fits your time and starts from what you already know.",
          tableName: "Courses")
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
          Text("Who it's for", tableName: "Courses", comment: "Header of who a course is for"),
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
            "What you'll be able to do", tableName: "Courses",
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
        CatalogStartActions(courseID: courseID, goal: goal, tryLessonID: nil)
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
        CatalogStartActions(courseID: courseID, goal: goal, tryLessonID: nil)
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
      .listRowBackground(Color.clear)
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
