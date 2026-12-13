import SwiftUI

/// What the learner unfolded in a course's outline, by level or area. Kept by the screen above its
/// panes, so folding or unfolding keeps it.
struct CourseOutlineDisclosures {
  var expanded: [String: Bool] = [:]
  var showsAll: [String: Bool] = [:]
}

extension Binding<CourseOutlineDisclosures> {
  fileprivate func isExpanded(_ key: String, otherwise: Bool) -> Binding<Bool> {
    Binding<Bool> {
      wrappedValue.expanded[key] ?? otherwise
    } set: {
      wrappedValue.expanded[key] = $0
    }
  }

  fileprivate func isShowingAll(_ key: String, otherwise: Bool) -> Binding<Bool> {
    Binding<Bool> {
      wrappedValue.showsAll[key] ?? otherwise
    } set: {
      wrappedValue.showsAll[key] = $0
    }
  }
}

/// Where the learner's plan is in a course's outline. While a signed-in learner's summary is on its
/// way no level opens, so none closes under them.
enum OutlineLearner: Equatable {
  case waiting
  /// A visitor, or a learner whose plan doesn't follow the course.
  case noPlan
  /// `chapterID` holds the plan's next lesson; nil while that lesson isn't written into a chapter,
  /// when `level` still says where the plan is.
  case follows(chapterID: String?, level: CourseLevel?)

  init(signedIn: Bool, summary: LoadState<LearnerSummary>, courseID: String) {
    guard signedIn else {
      self = .noPlan
      return
    }

    switch summary {
    case .idle, .loading:
      self = .waiting
    case .loaded(let summary):
      self =
        summary.goals.first { $0.courseID == courseID }
        .map { .follows(chapterID: $0.courseChapterID, level: $0.courseLevel) } ?? .noPlan
    case .empty, .failed:
      self = .noPlan
    }
  }

  func opens(_ level: CourseLevel, isFirst: Bool) -> Bool {
    switch self {
    case .waiting:
      false
    case .noPlan, .follows(_, nil):
      isFirst
    case .follows(_, let open?):
      open == level
    }
  }

  func isHere(chapterID: String) -> Bool {
    if case .follows(let here?, _) = self {
      return here == chapterID
    }

    return false
  }

  func isHere(level: CourseLevel) -> Bool {
    self == .follows(chapterID: nil, level: level)
  }

  /// A long list opens its fold when the fold hides the learner's chapter.
  func unfolds(_ chapterIDs: [String]) -> Bool {
    chapterIDs.contains { isHere(chapterID: $0) }
  }
}

struct CourseOutlineSections: View {
  let detail: CourseDetail
  /// Places an exam course's chapters in its subjects.
  let example: CoursePlanExample?
  let lead: String?
  let learner: OutlineLearner
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    let chapters = detail.chapters.sorted { $0.position < $1.position }

    // A heading with nothing under it of its own heads the first part of the outline: the section's
    // gap goes above it instead of between them.
    let headsOutline = lead == nil && !chapters.isEmpty

    Section {
      if let lead {
        Text(lead)
          .layoutSectionText()
      }

      if chapters.isEmpty {
        Label {
          Text(
            "Once you build your plan, we prepare this course's lessons, starting from what you already know.",
            tableName: "Courses", comment: "A course outline before its chapters are written")
        } icon: {
          Image(systemName: "sparkles")
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
        }
        .layoutSectionText()
      }
    } header: {
      SectionTitle(
        Text("Course outline", tableName: "Courses", comment: "Header of a course's outline"),
        role: .section
      ) {
        if let size = sizeFacts(chapters) {
          FactSegments(size)
        }
      }
      .padding(.top, headsOutline ? listSectionGap : 0)
    }
    .sectionSpacing(headsOutline ? 0 : listSectionGap)

    if let example, let areaOf = example.areaByChapter, !chapters.isEmpty {
      CourseAreaOutline(
        areaOf: areaOf, areas: example.areaNames, chapters: chapters, course: detail.course,
        learner: learner, disclosures: $disclosures)
    } else if !chapters.isEmpty {
      let bands = courseLevelBands(chapters)

      if detail.course.levels.count == 1, let band = bands.first, bands.count == 1 {
        Section {
          if learner.isHere(level: band.level) {
            YouAreHere()
          }
          OutlineChapterRows(
            chapters: chapters, course: detail.course, learner: learner, disclosures: $disclosures,
            key: "level:\(band.level)")
        }
      } else {
        ForEach(detail.course.levels, id: \.self) { level in
          if let band = bands.first(where: { $0.level == level }) {
            CourseLevelOutline(
              band: band, course: detail.course, learner: learner,
              isOpen: learner.opens(level, isFirst: level == bands.first?.level),
              disclosures: $disclosures)
          } else {
            UnwrittenLevel(
              level: level, audience: detail.course.audience, isHere: learner.isHere(level: level))
          }
        }
      }
    }
  }

  private func sizeFacts(_ chapters: [CourseChapter]) -> [String]? {
    guard !chapters.isEmpty else {
      return nil
    }

    let lessonCount = detail.course.lessonCount
    let chapterText = String(
      localized: "\(chapters.count) chapters", table: "Courses",
      locale: .appLanguage, comment: "How many chapters a course or an exam area has")

    guard lessonCount > 0 else {
      return [chapterText]
    }

    let lessonText = String(
      localized: "\(lessonCount) lessons", table: "Courses",
      locale: .appLanguage, comment: "How many lessons a course has, before how long it takes")
    return [chapterText, lessonText, catalogDurationText(minutes: detail.course.estimatedMinutes)]
  }
}

private struct CourseLevelOutline: View {
  let band: CourseLevelBand
  let course: Course
  let learner: OutlineLearner
  let isOpen: Bool
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    let key = "level:\(band.level)"
    let isExpanded = $disclosures.isExpanded(key, otherwise: isOpen)

    Section {
      OutlineDisclosure(isExpanded: isExpanded) {
        OutlineChapterRows(
          chapters: band.chapters, course: course, learner: learner,
          disclosures: $disclosures, key: key)
      } label: {
        OutlineZoneLabel(chapters: band.chapters, expanded: isExpanded.wrappedValue) {
          LevelTitle(
            level: band.level, audience: course.audience,
            isHere: learner.isHere(level: band.level))
        }
      }
    }
  }
}

private struct OutlineZoneLabel<Title: View>: View {
  let chapters: [CourseChapter]
  let expanded: Bool
  @ViewBuilder let title: Title

  private var count: some View {
    Text(
      "\(chapters.count) chapters", tableName: "Courses",
      comment: "How many chapters a course or an exam area has"
    )
    .typeStyle(.data)
    .foregroundStyle(.mutedForeground)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          title
          count
        }
        .fixedSize(horizontal: true, vertical: false)

        VStack(alignment: .leading, spacing: 4) {
          title
          count.layoutPart(.value)
        }
        .layoutStacks(true)
      }

      if !expanded {
        ForEach(chapters.prefix(3)) { chapter in
          Text(verbatim: chapter.title)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .layoutPart(.note, text: Text(verbatim: chapter.title))
        }
      }
    }
    .accessibilityElement(children: .combine)
  }
}

/// A `DisclosureGroup` in a list indents what it opens, where main's outline keeps its chapters on
/// the page margin; so the label row opens and closes the rows after it.
private struct OutlineDisclosure<Label: View, Content: View>: View {
  @Binding var isExpanded: Bool
  @ViewBuilder let content: Content
  @ViewBuilder let label: Label

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Button {
      withAnimation(reduceMotion ? nil : .default) {
        isExpanded.toggle()
      }
    } label: {
      HStack(spacing: 12) {
        label
          .frame(maxWidth: .infinity, alignment: .leading)

        DisclosureChevron(foldIsOpen: isExpanded)
      }
    }
    .accessibilityValue(
      isExpanded
        ? Text("Expanded", tableName: "Courses", comment: "VoiceOver: a level's chapters are shown")
        : Text(
          "Collapsed", tableName: "Courses", comment: "VoiceOver: a level's chapters are hidden"))

    if isExpanded {
      content
        .layoutNest()
    }
  }
}

/// A level the course covers with no chapter written yet, so a learner sees the whole course it
/// promises. It has nothing to open.
private struct UnwrittenLevel: View {
  let level: CourseLevel
  let audience: String?
  let isHere: Bool

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 2) {
        LevelTitle(level: level, audience: audience, isHere: isHere)

        Text(
          "Chapters are ready by the time you reach this level.", tableName: "Courses",
          comment:
            "Under the name of a course's level, such as Intermediate, whose chapters aren't ready yet"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .layoutPart(.note)
      }
      .accessibilityElement(children: .combine)
    }
  }
}

private struct LevelTitle: View {
  let level: CourseLevel
  let audience: String?
  let isHere: Bool

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        title
        here
      }

      VStack(alignment: .leading, spacing: 2) {
        title
        here
      }
    }
  }

  private var title: some View {
    Text(level.title(audience: audience))
      .typeStyle(.body.weight(.semibold))
      .layoutPart(.label, text: Text(level.localizedTitle))
  }

  @ViewBuilder
  private var here: some View {
    if isHere {
      YouAreHere()
    }
  }
}

/// Marks the chapter of the next lesson in the learner's plan, or its level while that lesson isn't
/// written into a chapter yet.
private struct YouAreHere: View {
  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: "smallcircle.filled.circle.fill")
        .symbolRenderingMode(.hierarchical)
        .imageScale(.small)
        .accessibilityHidden(true)

      Text(
        "You are here", tableName: "Courses",
        comment: "On a course's outline, marks the chapter or level the learner's plan is at")
    }
    .typeStyle(.note)
    .foregroundStyle(.successText)
  }
}

/// A chapter the estimate can't place in an area yet isn't listed. Chapters keep the course's order.
private struct CourseAreaOutline: View {
  let areaOf: [String: String]
  let areas: [String]
  let chapters: [CourseChapter]
  let course: Course
  let learner: OutlineLearner
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    let names = areas.reduce(into: [String]()) { names, name in
      if !names.contains(name), chapters.contains(where: { areaOf[$0.id] == name }) {
        names.append(name)
      }
    }

    if names.count <= 1 {
      Section {
        OutlineChapterRows(
          chapters: chapters, course: course, learner: learner, disclosures: $disclosures,
          key: "areas")
      }
    } else {
      ForEach(names, id: \.self) { name in
        let areaChapters = chapters.filter { areaOf[$0.id] == name }
        let key = "area:\(name)"
        let isExpanded = $disclosures.isExpanded(
          key,
          otherwise: name == names.first || learner.unfolds(areaChapters.map(\.id)))

        Section {
          OutlineDisclosure(isExpanded: isExpanded) {
            OutlineChapterRows(
              chapters: areaChapters, course: course, learner: learner,
              disclosures: $disclosures, key: key)
          } label: {
            OutlineZoneLabel(chapters: areaChapters, expanded: isExpanded.wrappedValue) {
              Text(name)
                .typeStyle(.body.weight(.semibold))
                .layoutPart(.label, text: Text(name))
            }
          }
        }
      }
    }
  }
}

private struct OutlineChapterRows: View {
  private static let shown = 6
  /// A list only a little longer shows whole: a fold that hides two chapters saves nothing.
  private static let foldedFrom = shown + 3

  let chapters: [CourseChapter]
  let course: Course
  let learner: OutlineLearner
  @Binding var disclosures: CourseOutlineDisclosures
  let key: String

  @ScaledMetric(relativeTo: .caption) private var numberWidth = OutlineChapterRow.numberWidth

  var body: some View {
    let folds = chapters.count >= Self.foldedFrom
    let showsAll = $disclosures.isShowingAll(
      key, otherwise: learner.unfolds(chapters.dropFirst(Self.shown).map(\.id)))

    ForEach(folds && !showsAll.wrappedValue ? Array(chapters.prefix(Self.shown)) : chapters) {
      chapter in
      let reference = ChapterReference((course, chapter))
      NavigationLink(value: CourseDestination.chapter(reference)) {
        OutlineChapterRow(chapter: chapter, isHere: learner.isHere(chapterID: chapter.id))
      }
      ForEach(Array(chapter.lessons.enumerated()), id: \.element.id) { index, lesson in
        NavigationLink(
          value: CourseDestination.lesson(
            LessonReference(
              chapter: reference, chapterNumber: chapter.position + 1, id: lesson.id,
              lessonCount: chapter.lessons.count, number: index + 1, title: lesson.title))
        ) {
          Text(verbatim: lesson.title)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .fixedSize(horizontal: false, vertical: true)
            .layoutPart(.label, text: Text(verbatim: lesson.title))
            .padding(.leading, numberWidth + OutlineChapterRow.spacing)
            .layoutRow(.listGroup)
        }
      }
      .layoutNest()
    }

    if folds {
      Button {
        showsAll.wrappedValue.toggle()
      } label: {
        if showsAll.wrappedValue {
          Text(
            "Show fewer chapters", tableName: "Courses", comment: "Folds a long list of chapters")
        } else {
          Text(
            "Show \(chapters.count - Self.shown) more chapters", tableName: "Courses",
            comment: "Unfolds the rest of a long list of chapters")
        }
      }
      .padding(.leading, numberWidth + OutlineChapterRow.spacing)
      .layoutCellControl("button")
    }
  }
}

/// Main's row: the number in a column of its own, so a title starts on one edge past chapter 9.
private struct OutlineChapterRow: View {
  static let numberWidth = 24.0
  static let spacing = 16.0

  let chapter: CourseChapter
  let isHere: Bool

  @ScaledMetric(relativeTo: .caption) private var numberWidth = Self.numberWidth

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: Self.spacing) {
      Text(chapter.position + 1, format: .number)
        .layoutPart(.lead)
        .typeStyle(.data)
        .capitalsLevel(.data, with: .body.weight(.semibold))
        .foregroundStyle(.faint)
        .frame(minWidth: numberWidth, alignment: .leading)

      VStack(alignment: .leading, spacing: 4) {
        Text(chapter.title)
          .typeStyle(.body.weight(.semibold))
          .fixedSize(horizontal: false, vertical: true)
          .layoutPart(.label, text: Text(chapter.title))

        if isHere {
          YouAreHere()
        }
      }
    }
    .layoutRow(.listGroup)
  }
}
