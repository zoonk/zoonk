import SwiftUI

/// Main's `CvReading`: the file and its bar, in the place its rows will take.
struct CVReading: View {
  @Environment(PeopleStore.self) private var store
  let run: String
  let onStop: (CVProblem) -> Void

  var body: some View {
    GenerationFollower(
      generationID: run, kind: .cvImport, readResult: store.readAfterCV,
      onStop: { onStop($0 == "contentValidationFailed" ? .empty : .failed) }
    ) { followed in
      VStack(alignment: .leading, spacing: 20) {
        HStack(spacing: 16) {
          Image(systemName: "doc.text").foregroundStyle(.mutedForeground)
            .frame(width: 48, height: 48)
            .background(.muted, in: RoundedRectangle(cornerRadius: Radius.lg))
            .accessibilityHidden(true)
          name.typeStyle(.reading.weight(.semibold)).lineLimit(1).truncationMode(.middle)
        }

        if let failure = followed.failure {
          GenerationFailureNotice(
            failure: failure, isActing: followed.isRestarting, act: followed.retry)
        } else {
          GenerationWaitBar(wait: followed.wait, isTitled: false)
        }
      }
    }.listRowSeparator(.hidden)
  }

  private var name: Text {
    if let name = store.cvNames[run] { return Text(verbatim: name) }
    return Text(
      "Your CV", tableName: "People",
      comment: "Beside a CV that's being read, once its file's name isn't known.")
  }
}

enum CVProblem {
  case empty, failed

  var message: Text {
    switch self {
    case .empty:
      Text(
        "We couldn’t find your jobs in that file. Try another one, or add them here.",
        tableName: "People", comment: "No jobs were found in the file.")
    case .failed:
      Text(
        "We couldn’t read your CV. Try again, or add your jobs here.", tableName: "People",
        comment:
          "When something went wrong while reading the CV somebody gave. “Here” is their own page.")
    }
  }
}
