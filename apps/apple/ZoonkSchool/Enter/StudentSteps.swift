import SwiftUI

/// What's on the board. It opens the class's numbers, and nobody's name.
struct ClassCodeStep: View {
  let flow: EnterFlow

  var body: some View {
    StepPage(LocalizedStringResource("What’s your class’s code?", table: "Enter")) {
      CodeEntry(
        label: LocalizedStringResource("Your class’s code", table: "Enter"), kind: .letters,
        wrongWords: LocalizedStringResource(
          "That code isn’t right. Check the board or your card.", table: "Enter"), flow: flow)

      WayRows {
        CardWay(flow: flow)
        EmailWay(flow: flow)
        AdultWay(flow: flow)
      }
    }
  }
}

/// An older student's own email. Whether a school has it is never said.
struct StudentEmailStep: View {
  @Bindable var flow: EnterFlow

  var body: some View {
    AddressStep(
      title: LocalizedStringResource("What’s your email?", table: "Enter"),
      address: $flow.studentEmail, flow: flow, send: flow.sendStudentCode)
  }
}

/// For somebody who studies at more than one, once their code was right.
struct PickSchoolStep: View {
  let schools: [StudentsSchool]
  let flow: EnterFlow

  var body: some View {
    StepPage(LocalizedStringResource("Which school?", table: "Enter")) {
      if let problem = flow.problem { ProblemLine(problem: problem) }

      WayRows {
        ForEach(schools, id: \.id) { one in
          Button {
            flow.pick(schoolId: one.id)
          } label: {
            ListRow(one.school.name) { SchoolCrest(one.school) }
              .disclosureChevron()
              .frame(maxWidth: .infinity, minHeight: minimumRowHeight, alignment: .leading)
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
        }
      }
      .disabled(flow.isBusy)
    }
  }
}

private struct CardWay: View {
  let flow: EnterFlow

  var body: some View {
    WayRow(
      symbol: "qrcode.viewfinder", title: LocalizedStringResource("Use my card", table: "Enter")
    ) { flow.go(.camera) }
  }
}

private struct EmailWay: View {
  let flow: EnterFlow

  var body: some View {
    WayRow(
      symbol: "envelope", title: LocalizedStringResource("Use my email", table: "Enter")
    ) { flow.go(.studentEmail) }
  }
}

private struct AdultWay: View {
  let flow: EnterFlow

  var body: some View {
    WayRow(
      symbol: "person", title: LocalizedStringResource("I’m not a student", table: "Enter")
    ) { flow.go(.email) }
  }
}

/// The class as numbers, big enough for a small finger. A tablet several classes share shows each.
struct NumberStep: View {
  let flow: EnterFlow

  var body: some View {
    if let shown = flow.shownClass {
      StepPage(
        LocalizedStringResource("What’s your number?", table: "Enter"), school: shown.school
      ) {
        VStack(alignment: .leading, spacing: 20) {
          classes(shown)

          LazyVGrid(columns: [GridItem(.adaptive(minimum: 68), spacing: 10)], spacing: 10) {
            ForEach(shown.students, id: \.number) { student in
              Button {
                flow.pick(student)
              } label: {
                SquareTile {
                  Text(student.number, format: .number)
                    .typeStyle(.section.monospacedDigit())
                    .minimumScaleFactor(0.5)
                }
              }
              .buttonStyle(TileStyle(radius: 16))
            }
          }
        }

        WayRows {
          CardWay(flow: flow)
          if shown.hasEmails { EmailWay(flow: flow) }
          WayRow(
            symbol: "plus", title: LocalizedStringResource("Another class", table: "Enter")
          ) { flow.go(.classCode) }
          AdultWay(flow: flow)
        }
      }
    } else if flow.classesFailed {
      PageNotRead(error: .unavailable) { flow.loadClasses() }
    } else {
      PageLoading()
    }
  }

  @ViewBuilder
  private func classes(_ shown: ClassNumbers) -> some View {
    let all = (flow.classes ?? []).sorted {
      $0.name.localizedStandardCompare($1.name) == .orderedAscending
    }

    if all.count > 1 {
      // Each stays where it was, whichever is shown.
      FlowLayout(spacing: 8) {
        ForEach(all, id: \.code) { one in
          Button {
            flow.pick(one)
          } label: {
            Text(verbatim: one.name)
              .typeStyle(.rowTitle)
              .padding(.horizontal, 16)
              .frame(minHeight: 44)
              .foregroundStyle(Color(one.code == shown.code ? .background : .foreground))
              .background(one.code == shown.code ? Color(.foreground) : .muted, in: .capsule)
          }
          .buttonStyle(.plain)
          .accessibilityAddTraits(one.code == shown.code ? .isSelected : [])
        }
      }
    } else {
      Text(verbatim: shown.name)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
    }
  }
}

/// As wide as its column, and as high as it's wide.
struct SquareTile<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    Color.clear
      .aspectRatio(1, contentMode: .fit)
      .overlay { content }
  }
}

/// A tile a child taps: quiet, and smaller under the finger.
struct TileStyle: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let radius: CGFloat

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .foregroundStyle(Color(.foreground))
      .background(Color.muted.opacity(0.6), in: .rect(cornerRadius: radius))
      .contentShape(.rect(cornerRadius: radius))
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.95 : 1)
  }
}

/// An older student without a camera types what's printed under their name.
struct CardCodeStep: View {
  let flow: EnterFlow

  var body: some View {
    StepPage(
      LocalizedStringResource("What’s the code on your card?", table: "Enter"),
      school: flow.shownClass?.school
    ) {
      CodeEntry(
        label: LocalizedStringResource("The code on your card", table: "Enter"), kind: .letters,
        flow: flow)
    }
  }
}

struct CameraStep: View {
  let flow: EnterFlow

  var body: some View {
    StepPage(LocalizedStringResource("Show me your card", table: "Enter")) {
      SquareCamera(onSquare: flow.read)

      WayRows {
        WayRow(
          symbol: "key", title: LocalizedStringResource("Use my class’s code", table: "Enter")
        ) { flow.go(.classCode) }
        AdultWay(flow: flow)
      }
    }
  }
}

/// A card opens the app by itself. Whoever is signed in on this device leaves first, and nobody by
/// surprise.
struct CardStep: View {
  let flow: EnterFlow
  let close: (() -> Void)?

  var body: some View {
    let people = flow.peopleHere

    if !people.isEmpty {
      StepPage(
        LocalizedStringResource(
          "Log \(people.formatted(.list(type: .and))) out so a student can log in?", table: "Enter",
          comment: "The names of whoever is signed in on this device")
      ) {}
      .bottomBar {
        if let close {
          Button(action: close) { Text("Stay logged in", tableName: "Enter") }
            .buttonStyle(.outline)
        }
        Button(action: flow.endEveryone) { Text("Log out", tableName: "Enter") }
          .buttonStyle(.mainAction)
      }
    } else if flow.problem != nil {
      StepPage(LocalizedStringResource("That didn’t work. Try again.", table: "Enter")) {}
        .bottomBar {
          Button(action: flow.sendCard) { Text("Try again", tableName: "Enter") }
            .buttonStyle(.mainAction)
        }
    } else {
      PageLoading()
        .accessibilityLabel(Text("Logging you in", tableName: "Enter"))
    }
  }
}

/// Asked once, of an older student on a device their class doesn't share yet.
struct DeviceStep: View {
  let flow: EnterFlow

  var body: some View {
    StepPage(LocalizedStringResource("Whose device is this?", table: "Enter")) {
      if let problem = flow.problem { ProblemLine(problem: problem) }

      WayRows {
        WayRow(
          symbol: "iphone", title: LocalizedStringResource("Mine", table: "Enter"),
          detail: LocalizedStringResource("You stay logged in for a month", table: "Enter")
        ) { flow.say(isShared: false) }
        WayRow(
          symbol: "building.columns",
          title: LocalizedStringResource("The school’s", table: "Enter"),
          detail: LocalizedStringResource("You’re logged out tonight", table: "Enter")
        ) { flow.say(isShared: true) }
      }
      .disabled(flow.isBusy)
    }
  }
}

/// Where a child goes when only their teacher can let them in. It never says how many tries there
/// were, nor why a school left.
struct AskTeacherStep: View {
  let schoolLeft: Bool

  var body: some View {
    ScrollView {
      VStack(spacing: 24) {
        Image(systemName: "hand.raised")
          .typeStyle(.heroTitle)
          .frame(width: 128, height: 128)
          .background(.muted, in: .circle)
          .accessibilityHidden(true)

        Group {
          if schoolLeft {
            Text("Your school isn’t using Zoonk right now. Ask your teacher.", tableName: "Enter")
          } else {
            Text("Put your hand up. Your teacher will let you in.", tableName: "Enter")
          }
        }
        .typeStyle(.pageTitle)
        .multilineTextAlignment(.center)
        .accessibilityAddTraits(.isHeader)
      }
      .padding(.top, 64)
      .taskColumn()
    }
    .background(Color(.background))
  }
}
