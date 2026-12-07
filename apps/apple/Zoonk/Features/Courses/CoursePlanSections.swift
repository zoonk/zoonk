import SwiftUI

/// Only a course read to its end: an exam course's first screen already says the exam's date and
/// that the plan runs until it, and how much fits depends on the learner's own time.
struct CoursePlanSections: View {
  let chapters: [CourseChapter]
  let firstDay: [CoursePlanEstimate.FirstDayLesson]
  let minutes: Int
  let weeks: Int

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        Text(
          planReadout(
            AttributedString(
              localized: "~\(weeks) weeks", table: "Courses",
              locale: .appLanguage, comment: "How many weeks a course's plan takes"),
            number: "~\(weeks.formatted(.number.locale(.appLanguage)))"))

        Text(
          "Studying \(minutes) minutes a day. Your plan skips what you already know, so it can take less.",
          tableName: "Courses", comment: "Under the weeks a course's plan takes"
        )
        .foregroundStyle(.mutedForeground)
      }
      .padding(.vertical, 4)
      .layoutBlock(.readout)
    } header: {
      SectionTitle(
        Text(
          "How long it takes", tableName: "Courses",
          comment: "Header of how long a course takes to finish"), role: .section)
    }

    if !firstDay.isEmpty {
      PlanFirstDay(chapters: chapters, lessons: firstDay)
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

/// The total is the day's own time, and each row its share of it, so the rows add up to the total
/// over them.
private struct PlanFirstDay: View {
  private static let shown = 3

  let chapters: [CourseChapter]
  let lessons: [CoursePlanEstimate.FirstDayLesson]

  var body: some View {
    let rows = zip(lessons, roundToTotal(lessons.map(\.dayMinutes))).map {
      (lesson: $0, minutes: $1)
    }
    let folded = rows.dropFirst(Self.shown)

    Section {
      ForEach(rows.prefix(Self.shown), id: \.lesson.id) { row in
        ListRow(
          row.lesson.title,
          description: chapters.first { $0.id == row.lesson.chapterID }.map { Text($0.title) }
        ) {
          KindMark(kind: .lesson)
        } trailing: {
          Text(studyDuration(minutes: row.minutes))
        }
      }

      if !folded.isEmpty {
        Text(
          "+ \(folded.count) more lessons\u{00A0}· \(studyDuration(minutes: total(folded)))",
          tableName: "Courses", comment: "The rest of an example plan's first day, folded"
        )
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
        .layoutSectionText()
      }
    } header: {
      SectionTitle(
        Text(
          "Your first day", tableName: "Courses",
          comment: "Header of the lessons a course's plan starts with")
      ) {
        Text(
          "\(lessons.count) lessons\u{00A0}· \(studyDuration(minutes: total(rows[...])))",
          tableName: "Courses",
          comment: "How many lessons an example plan's first day has, and how long")
      }
    }
  }

  private func total(_ rows: ArraySlice<(lesson: CoursePlanEstimate.FirstDayLesson, minutes: Int)>)
    -> Int
  {
    rows.reduce(0) { $0 + $1.minutes }
  }
}
