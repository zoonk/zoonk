import SwiftUI

/// Main's `CoursePlanWindow`: how many lessons the course has and its first ones, an example before
/// anyone's level is known.
struct CoursePlanSections: View {
  private static let firstLessons = 3

  let chapters: [CourseChapter]

  var body: some View {
    let sorted = chapters.sorted { $0.position < $1.position }
    let lessonCount = sorted.reduce(0) { $0 + ($1.lessonCount ?? $1.lessons.count) }
    let first = sorted.first { !$0.lessons.isEmpty }

    if lessonCount > 0 {
      Section {
        VStack(alignment: .leading, spacing: 8) {
          Text(
            planReadout(
              AttributedString(
                localized: "\(lessonCount) lessons", table: "Courses", locale: .appLanguage,
                comment: "How many lessons a course has"),
              number: lessonCount.formatted(.number.locale(.appLanguage))))

          Text(
            "You study the next few, then a short practice on them. Your plan skips what you already know.",
            tableName: "Courses", comment: "Under the lessons a course has"
          )
          .foregroundStyle(.mutedForeground)
        }
        .padding(.vertical, 4)
        .layoutBlock(.readout)
      } header: {
        SectionTitle(
          Text(
            "A few lessons at a time", tableName: "Courses",
            comment:
              "Heading on a course's page: the learner studies the course in small groups of lessons."
          ), role: .section)
      }

      if let first {
        Section {
          ForEach(first.lessons.prefix(Self.firstLessons)) { lesson in
            ListRow(lesson.title) {
              KindMark(kind: .lesson)
            } trailing: {
              Text(studyDuration(minutes: lesson.estimatedMinutes))
            }
          }
        } header: {
          SectionTitle(
            Text(
              "Your first lessons", tableName: "Courses",
              comment: "Heading over the first few lessons a new learner of this course studies."))
        }
      }
    }
  }
}

private func planReadout(_ text: AttributedString, number: String) -> AttributedString {
  var readout = text
  readout.font = .title3.weight(.medium)
  readout.foregroundColor = .mutedForeground

  if let range = readout.range(of: number) {
    readout[range].font = .largeTitle.weight(.semibold).monospacedDigit()
    readout[range].foregroundColor = .primary
  }

  return readout
}
