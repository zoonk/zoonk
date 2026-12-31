#if DEBUG
  import SwiftUI

  struct DebugLearn: View {
    enum Piece: String, CaseIterable {
      case learn, first, halfway, fight, call, review, mock, essay, test, examEnd, held, finish
      case nearFlag, anotherStage, lessonDone, stageEnd, beforeFight, beforeCall, atFlag, stageExam,
        upNext, upNextFight, upNextCall, upNextMock
    }

    let piece: Piece
    @State private var selected: Int?
    @Environment(\.listRowGutter) private var gutter

    private static func picture(_ name: String) -> LessonPicture? {
      guard let path = Bundle.main.path(forResource: "Gallery-\(name)", ofType: "webp"),
        let image = UIImage(contentsOfFile: path)
      else { return nil }
      return LessonPicture(image)
    }

    private static let camera = picture("camera")
    private static let window = picture("window")
    private static let bulb = picture("light-bulb")
    private static let palette = picture("paint-palette")

    private var road: StudyRoad {
      let first = piece == .first
      let call = piece == .call || piece == .beforeCall
      let atCloser = call || piece == .fight || piece == .beforeFight
      let finished = piece == .finish || piece == .atFlag
      let current =
        first ? 1 : piece == .stageExam ? 18 : atCloser || finished || piece == .stageEnd ? 12 : 11
      var marks = [StudyRoad.Mark]()
      for n in 1...(finished ? 12 : piece == .nearFlag ? 11 : 30) {
        let title = n == 12 ? "Portraits in daylight" : "Color at capture"
        marks.append(
          .init(
            id: .stage(n), title: title,
            done: n < current || (n == current && (atCloser || finished))))
        if n.isMultiple(of: 3), !(piece == .atFlag && n == 12) {
          marks.append(.init(id: .closer(n), title: "", call: call, done: n < current || finished))
        }
      }
      marks.append(.init(id: .flag, title: "Photography"))
      let buddy = BuddyLook(
        kind: call ? .otto : piece == .mock ? .beep : piece == .nearFlag ? .noodle : .zu,
        belt: first ? .white : .yellow, energy: 80)
      return StudyRoad(
        marks: marks, current: finished ? .flag : atCloser ? .closer(current) : .stage(current),
        buddy: buddy, days: piece == .mock ? "12 days" : nil,
        percent: call ? "A1 9.1%" : first ? "0.4%" : finished ? "100%" : "40%")
    }

    private var cover: StudyCover {
      switch piece {
      case .call, .upNextCall:
        .init(
          art: .activity(.conversation), title: "Call with Giulia",
          line: "Giulia wants to meet for coffee. Agree on a time with her.")
      case .fight, .upNextFight:
        .init(
          art: .activity(.challenge), title: "The Trickster",
          line: "“Think you know it? Show me.”")
      case .review:
        .init(
          art: .activity(.review), title: "Review", line: "10 questions on what you’ve learned.")
      case .mock, .upNextMock:
        .init(art: .activity(.mock), title: "Mock exam", line: "5 h 30 · 90 questions")
      case .essay:
        .init(art: .activity(.essay), title: "Writing", line: "What makes a photograph memorable?")
      case .test:
        .init(art: .activity(.test), title: "Test on every topic", line: "See what you can skip.")
      case .examEnd:
        .init(
          art: .finish, title: "Your exam is over",
          line: "Add your result, or keep going from where you are.")
      case .held:
        .init(
          art: .lesson(Self.camera, held: true), title: "Custom white balance",
          line: "You’ve used your free lessons. More on January 12.")
      case .finish:
        .init(art: .finish, title: "A2", line: "Conversations in Italian")
      case .first:
        .init(
          art: .lesson(nil), title: "What the dial does",
          line: "Turn the dial once and see what each letter changes.")
      case .upNext:
        .init(
          art: .lesson(Self.window), title: "Mixed light sources",
          line: "A window on one side, a lamp on the other. Get one skin color.")
      default:
        .init(
          art: .lesson(Self.camera), title: "Custom white balance",
          line: "Why a white plate turns orange under a lamp, and how to fix it.")
      }
    }

    private var action: String {
      switch piece {
      case .halfway: "Continue"
      case .fight: "Fight"
      case .held: "Subscribe"
      case .examEnd: "Keep studying"
      default: "Start"
      }
    }

    private var lessons: [StageLessons.Lesson] {
      if piece == .first {
        return [
          .init(
            id: "window", title: "Letting in more light", art: .lesson(Self.window), done: false)
        ]
      }
      let done = piece == .fight || piece == .call
      return [
        .init(
          id: "bulb", title: "White balance settings", art: .lesson(Self.bulb),
          done: piece != .anotherStage),
        .init(id: "window", title: "Mixed light sources", art: .lesson(Self.window), done: done),
        .init(
          id: "palette", title: "Color relationships in composition", art: .lesson(Self.palette),
          done: done),
      ]
    }

    private var upNextStop: GoalStop? {
      var stop = DebugGoalNext.firstBlock.next
      switch piece {
      case .upNextFight: stop?.kind = .trickster
      case .upNextCall: stop?.kind = .call
      case .upNextMock: return DebugGoalNext.mockNext.next
      default: break
      }
      return stop
    }

    var body: some View {
      ScrollView {
        content
          .padding(.horizontal, gutter)
      }
      .defaultScrollAnchor(.center, for: .alignment)
    }

    private var next: some View {
      NextCover(cover: cover, progress: piece == .halfway ? 0.45 : nil) {
        if [.review, .essay, .mock, .test, .examEnd].contains(piece) {
          Button {
          } label: {
            Text(verbatim: piece == .examEnd ? "Add result" : "Skip")
          }
          .buttonStyle(.outline)
        }
        Button {
        } label: {
          Text(verbatim: action)
        }
        .buttonStyle(.mainAction)
      }
    }

    @ViewBuilder var content: some View {
      switch piece {
      case .stageExam:
        StageEnd(
          number: 17, road: road, before: 0.142, after: 0.1448, whole: .exam("ENEM 2027"))
      case .stageEnd, .beforeFight, .beforeCall, .atFlag:
        StageEnd(
          number: piece == .stageEnd ? 11 : 12, road: road,
          before: piece == .atFlag ? 0.97 : piece == .beforeCall ? 0.23 : 0.4,
          after: piece == .atFlag ? 1 : piece == .beforeCall ? 0.27 : 0.43,
          whole: piece == .beforeCall ? .level("A1") : .goal)
      case .lessonDone:
        LessonDoneStage(
          number: 11, lessons: [.init(.done), .init(.done), .init(.later), .init(.later)],
          lessonsDone: 39, brainPower: 18)
      case .upNext, .upNextFight, .upNextCall, .upNextMock:
        VStack(spacing: 24) {
          UpNextCover(cover: cover)
          if let stop = upNextStop {
            UpNextActions(stop: stop) {}
          }
        }
      default:
        VStack(spacing: 16) {
          if piece != .examEnd {
            StageRoad(road: road, selected: selected ?? (piece == .anotherStage ? 12 : nil)) {
              place in
              if case .stage(let number) = place { selected = number }
            }
            .padding(.horizontal, -gutter)
          }
          let others = piece == .finish || piece == .examEnd ? [] : lessons
          if piece == .anotherStage {
            CoverShelf(lessons: others) { EmptyView() }
          } else {
            CoverShelf(lessons: others) { next }
          }
        }
      }
    }
  }
#endif
