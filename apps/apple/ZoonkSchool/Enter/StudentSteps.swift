import SwiftUI

/// What's on the board. It opens the class's numbers, and nobody's name.
struct ClassCodeStep: View {
  let flow: EnterFlow

  var body: some View {
    QuestionPage(
      LocalizedStringResource("What’s your class’s code?", table: "Enter"), kind: .loginCode
    ) {
      CodeEntry(
        label: LocalizedStringResource("Your class’s code", table: "Enter"), kind: .letters,
        wrongWords: LocalizedStringResource(
          "That code isn’t right. Check the board or your card.", table: "Enter"), flow: flow)

      OtherWays([.email, .card], flow: flow)
    }
  }
}

/// An older student's own email. Whether a school has it is never said.
struct StudentEmailStep: View {
  @Bindable var flow: EnterFlow

  var body: some View {
    AddressStep(
      title: LocalizedStringResource("What’s your email?", table: "Enter"), kind: .message,
      address: $flow.studentEmail, flow: flow, send: flow.sendStudentCode)
  }
}

/// For somebody who studies at more than one, once their code was right.
struct PickSchoolStep: View {
  let schools: [StudentsSchool]
  let flow: EnterFlow

  var body: some View {
    QuestionPage(LocalizedStringResource("Which school?", table: "Enter"), kind: .school) {
      if let problem = flow.problem { ProblemLine(problem: problem) }

      VStack(spacing: 0) {
        ForEach(schools, id: \.id) { one in
          if one.id != schools.first?.id { Divider() }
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

/// The class as numbers, big enough for a small finger. A tablet several classes share shows each.
struct NumberStep: View {
  @ScaledMetric(relativeTo: .title2) private var least = 60.0

  let flow: EnterFlow

  private var classes: [ClassNumbers] {
    (flow.classes ?? []).sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
  }

  var body: some View {
    if let shown = flow.shownClass {
      QuestionPage(
        String(localized: "What’s your number?", table: "Enter"),
        art: classes.count > 1 ? nil : .circle(ClassCircle(name: shown.name))
      ) {
        VStack(spacing: 20) {
          if classes.count > 1 { pills(shown) }

          LazyVGrid(columns: [GridItem(.adaptive(minimum: least), spacing: 12)], spacing: 12) {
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
              .buttonStyle(TileStyle(shape: .circle))
            }
          }
        }

        OtherWays([shown.hasEmails ? .email : nil, .card, .anotherClass], flow: flow)
      }
      .toolbar { SchoolTitle(school: shown.school) }
    } else if flow.classesFailed {
      PageNotRead(error: .unavailable) { flow.loadClasses() }
    } else {
      PageLoading()
    }
  }

  /// Each stays where it was, whichever is shown.
  private func pills(_ shown: ClassNumbers) -> some View {
    FlowLayout(spacing: 8) {
      ForEach(classes, id: \.code) { one in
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

  let shape: AnyShape

  init(shape: some Shape) {
    self.shape = AnyShape(shape)
  }

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .foregroundStyle(Color(.foreground))
      .background(Color.muted.opacity(0.6), in: shape)
      .contentShape(shape)
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.95 : 1)
  }
}

/// An older student without a camera types what's printed under their name.
struct CardCodeStep: View {
  let flow: EnterFlow

  var body: some View {
    QuestionPage(
      LocalizedStringResource("What’s the code on your card?", table: "Enter"), kind: .loginCard
    ) {
      CodeEntry(
        label: LocalizedStringResource("The code on your card", table: "Enter"), kind: .letters,
        flow: flow)
    }
    .toolbar { SchoolTitle(school: flow.shownClass?.school) }
  }
}

struct CameraStep: View {
  let flow: EnterFlow

  var body: some View {
    QuestionPage(LocalizedStringResource("Show me your card", table: "Enter"), kind: .loginCard) {
      SquareCamera(onSquare: flow.read)
      OtherWays([.email, .classCode], flow: flow)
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
      QuestionPage(
        LocalizedStringResource(
          "Log \(people.formatted(.list(type: .and))) out so a student can log in?", table: "Enter",
          comment: "The names of whoever is signed in on this device"), kind: .school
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
      QuestionPage(
        LocalizedStringResource("That didn’t work. Try again.", table: "Enter"), kind: .loginCard
      ) {}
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
    QuestionPage(LocalizedStringResource("Whose device is this?", table: "Enter"), kind: nil) {
      if let problem = flow.problem { ProblemLine(problem: problem) }

      Doors {
        Door(
          String(localized: "Mine", table: "Enter"), kind: .laptop,
          line: String(localized: "You stay logged in for a month", table: "Enter")
        ) { flow.say(isShared: false) }
        Door(
          String(
            localized: "The school’s", table: "Enter",
            comment: "[device] Whose device it is, beside “Mine”: one the school lends."),
          kind: .school,
          line: String(localized: "You’re logged out tonight", table: "Enter")
        ) { flow.say(isShared: true) }
      }
      .centered()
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
        StickerImage(name: PictureKind.askAdult.sticker)
          .frame(width: 112, height: 112)
          .frame(width: 176, height: 176)
          .background(Color.warning.opacity(0.15), in: .circle)

        Group {
          if schoolLeft {
            Text("Your school isn’t using Zoonk right now. Ask your teacher.", tableName: "Enter")
          } else {
            Text("Put your hand up. Your teacher will let you in.", tableName: "Enter")
          }
        }
        .typeStyle(.heroTitle)
        .multilineTextAlignment(.center)
        .frame(maxWidth: 384)
        .accessibilityAddTraits(.isHeader)
      }
      .padding(.top, 64)
      .taskColumn()
    }
    .background(Color(.background))
  }
}
