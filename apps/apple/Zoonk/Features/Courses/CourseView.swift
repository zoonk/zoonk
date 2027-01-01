import SwiftUI

struct CourseView: View {
  @Environment(CourseCatalogStore.self) private var catalog
  @State private var isFeedbackPresented = false

  let course: CourseReference

  var body: some View {
    Group {
      switch catalog.course(id: course.id).state {
      case .idle, .loading, .empty:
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
      case .failed(let failure):
        CatalogFailureRecoveryView(context: .course, failure: failure) {
          await catalog.course(id: course.id).refresh()
        }
      }
    }
    .loads(catalog.course(id: course.id))
    .toolbar {
      CatalogShareItem(title: course.title, url: catalog.course(id: course.id).value?.shareURL)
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
        CourseClosingSection(course: detail.course, goal: goal)
      }
    }
    .pageGoalSwitch()
    .pinnedStart {
      StartCourseButton(
        courseID: detail.course.id, chapterID: nil,
        job: detail.course.exam.flatMap { $0.jobs.count == 1 ? $0.jobs.first?.name : nil })
    }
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
    // Whoever wants an exam knows who it's for and what it leads to.
    if !detail.course.isExam {
      CourseFitSections(landingPage: detail.course.landingPage)
    }

    if let exam = detail.course.exam {
      ExamOrderSection(exam: exam)
      ExamSyllabusSections(exam: exam, lead: outlineLead, disclosures: $outline)
    } else if !detail.course.isExam {
      CourseOutlineSections(
        detail: detail, lead: outlineLead,
        learner: OutlineLearner(
          signedIn: !session.state.isSignedOut, summary: learner.summary.state,
          courseID: detail.course.id),
        disclosures: $outline)
    }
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

        HeroTitle(
          detail.course.isExam
            ? String(
              localized: "Get ready for the \(detail.course.title)", table: "Courses",
              comment:
                "The headline of an exam's course page. The value is the exam's name, such as “SAT” or “ENEM”. Say getting ready for it, never passing it: we don't promise a result."
            ) : detail.course.title)

        if let promise {
          Text(promise)
            .typeStyle(.lead)
            .foregroundStyle(.mutedForeground)
        }

        if let exam = detail.course.exam {
          ExamFacts(exam: exam)
        } else if detail.course.contentCountry != nil || detail.course.audience == "practitioner" {
          ContentCountryFacts(
            country: detail.course.contentCountry,
            forProfessionals: detail.course.audience == "practitioner")
        }

        PlanLine(start: .course)

        CatalogStartActions(
          courseID: detail.course.id, exam: detail.course.exam,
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
      RowSymbol(symbol)
        .markColumn()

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
  }

  let start: Start

  var body: some View {
    CourseHeroLine(symbol: "map") {
      switch start {
      case .chapter:
        Text(
          "We build you a study plan that starts at this chapter, a few lessons at a time.",
          tableName: "Courses")
      case .course:
        Text(
          "A plan of short lessons, starting at your level", tableName: "Courses",
          comment: "Under a course's title: what starting the course gives")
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
  let course: Course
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
        CatalogStartActions(courseID: course.id, exam: course.exam, tryLessonID: nil)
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
        CatalogStartActions(courseID: course.id, exam: course.exam, tryLessonID: nil)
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
