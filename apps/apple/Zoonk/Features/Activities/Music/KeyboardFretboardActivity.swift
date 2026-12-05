import SwiftUI

extension ActivityRenderer {
  static let keyboardFretboard = ActivityRenderer(
    template: "keyboardFretboard",
    badge: .by { content in
      (try? content.fields(as: KeyboardFretboardFields.self))?.isByEar == true
        ? .earTraining : nil
    }, grade: KeyboardFretboard.grade, canAnswer: \.hasPlayableInstrument,
    explain: { (checked: ActivityChecked, fields: KeyboardFretboardFields) in
      let isInteraction = if case .interaction = checked.content.check { true } else { false }

      guard !checked.isCorrect, !fields.showsPiano, isInteraction || fields.isByEar else {
        return nil
      }

      return AnyView(
        GuitarMirror(
          pitches: fields.target.pitches,
          spell: KeyboardFretboard.spelling([fields.target, fields.start]), isChecked: true,
          caption: Text(
            "One way to play the answer", tableName: "ActivitiesMusic",
            comment: "Above a guitar shape that plays the right notes, after the check")))
    },
    canvas: { context, fields in
      KeyboardFretboardCanvas(fields: fields, context: context)
    }
  )
}

/// The answer is the notes pressed, graded by pitch class. With a choice check the instrument is
/// free to explore.
private struct KeyboardFretboardCanvas: View {
  @State private var audio = MusicAudio()
  @State private var cantListen = LessonTodayChoices.standard.isChosenToday(.cantListen)

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext

  var body: some View {
    MusicCanvas(audio: audio) {
      if isPickedByEar {
        ByEarChoiceBoard(fields: fields, context: context, audio: audio, cantListen: $cantListen)
      } else if fields.showsPiano {
        PianoBoard(fields: fields, context: context, audio: audio, cantListen: $cantListen)
      } else {
        GuitarOnlyBoard(fields: fields, context: context, audio: audio, cantListen: $cantListen)
      }
    }
    .onChange(of: cantListen) { LessonTodayChoices.standard.setChosenToday(.cantListen, $1) }
    .onChange(of: audio.isUnavailable) { _, isUnavailable in
      if isUnavailable, fields.isByEar, context.phase == .answering, !cantListen {
        announcePolitely(SoundAsText.spoken(fields.target.spelling))
      }
    }
    .onDisappear { audio.close() }
  }

  /// A sound to name by ear from choices needs no instrument, as on main: only the sound.
  private var isPickedByEar: Bool {
    guard fields.isByEar, context.phase != .explore else {
      return false
    }

    if case .choice = context.check { return true }
    return false
  }
}

/// Main's by-ear choice board: the sound to play, and its name at the check in the room its hint
/// had, so the choices under it hold still.
private struct ByEarChoiceBoard: View {
  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio
  @Binding var cantListen: Bool

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  var body: some View {
    let readsSound = cantListen || audio.isUnavailable

    VStack(alignment: .leading, spacing: 12) {
      if !cantListen {
        MusicSoundButton(
          title: Text(
            "Play the sound", tableName: "ActivitiesMusic",
            comment: "Plays the chord or notes to find by ear")
        ) {
          audio.play(
            KeyboardFretboard.targetSound(fields.target),
            on: fields.showsPiano ? .piano : .guitar)
        }
      }

      ZStack(alignment: .leading) {
        Group {
          if readsSound {
            Text(
              "The sound plays: \(fields.target.spelling.map(MusicLabels.display).joined(separator: ", "))",
              tableName: "ActivitiesMusic",
              comment:
                "The notes a sound to find by ear plays, in order, for a learner who can't listen, like “The sound plays: G, C”"
            )
            .accessibilityLabel(SoundAsText.spoken(fields.target.spelling))
          } else {
            Text(
              "Play the sound, then pick.", tableName: "ActivitiesMusic",
              comment: "Before a sound to name by ear, above its choices"
            )
            .foregroundStyle(.mutedForeground)
          }
        }
        .typeStyle(.body)
        .opacity(isChecked ? 0 : 1)
        .accessibilityHidden(isChecked)

        Text(targetName)
          .typeStyle(.section)
          .opacity(isChecked ? 1 : 0)
          .accessibilityHidden(!isChecked)
      }

      if cantListen || !audio.isUnavailable {
        CantListenButton(cantListen: cantListen) {
          cantListen.toggle()

          if cantListen {
            announcePolitely(SoundAsText.spoken(fields.target.spelling))
          }
        }
        .disabled(isChecked)
      }
    }
  }

  private var targetName: String {
    switch fields.target {
    case .chord(let root, let quality):
      MusicLabels.chord(root: root, quality: quality)
    case .notes(let notes):
      String(
        localized: "\(notes.count) notes", table: "ActivitiesMusic",
        comment: "How many notes the target has, like “2 notes”")
    }
  }
}

private struct KeyboardFretboardState {
  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext

  var isInteraction: Bool {
    if case .interaction = context.check { true } else { false }
  }

  var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  /// A target found by ear shows once answered, even when the question only asked to name it.
  var showsAnswer: Bool {
    isChecked && (isInteraction || fields.isByEar)
  }

  func heading(shown: [Int]) -> NoteTarget? {
    if fields.isByEar, context.phase == .answering { return nil }
    let isBuilding = context.phase == .answering && isInteraction
    if !isBuilding, shown.sorted() == fields.target.pitches.sorted() { return fields.target }
    if let start = fields.start, shown.sorted() == start.pitches.sorted() { return start }
    return nil
  }

  var spell: (Int) -> String {
    KeyboardFretboard.spelling([fields.target, fields.start])
  }

  var initialPitches: [Int] {
    KeyboardFretboard.initialPitches(
      answer: context.answer, fields: fields, isInteraction: isInteraction, phase: context.phase)
  }
}

private struct PianoBoard: View {
  @ActivityState private var pressed: [Int]
  @Binding var cantListen: Bool

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio

  init(
    fields: KeyboardFretboardFields, context: ActivityCanvasContext, audio: MusicAudio,
    cantListen: Binding<Bool>
  ) {
    self.fields = fields
    self.context = context
    self.audio = audio
    _cantListen = cantListen
    _pressed = ActivityState(
      wrappedValue: KeyboardFretboardState(fields: fields, context: context).initialPitches,
      "pressed")
  }

  var body: some View {
    let state = KeyboardFretboardState(fields: fields, context: context)
    let spell = state.spell
    let shown = state.showsAnswer ? fields.target.pitches : pressed
    let marks =
      state.showsAnswer
      ? KeyboardFretboard.checkedMarks(
        expected: shown, pressed: state.isInteraction ? pressed : shown)
      : KeyboardFretboard.answeringMarks(pressed: pressed, start: fields.start?.pitches ?? [])

    KeyboardFretboardHeader(
      fields: fields, heading: state.heading(shown: shown),
      isRevealed: context.phase != .answering, notes: shown.map(spell),
      onPlayTarget: cantListen
        ? nil : { audio.play(KeyboardFretboard.targetSound(fields.target), on: .piano) },
      onHear: {
        audio.play(
          MusicSound.together(
            shown.map { KeyboardFretboard.keyboardFrom + $0 }, gap: KeyboardFretboard.chordGap),
          on: .piano)
      })

    PianoKeyboard(
      from: KeyboardFretboard.keyboardFrom, to: KeyboardFretboard.keyboardTo,
      label: String(
        localized: "Piano keys", table: "ActivitiesMusic",
        comment: "VoiceOver name of the piano keyboard"),
      marks: marks, nameOf: { MusicLabels.display(spell($0)) },
      spokenNameOf: { MusicLabels.spoken(spell($0)) },
      isPressed: { pressed.contains($0 % MusicNotes.octave) },
      onPress: state.isChecked ? nil : { press($0) })

    // Checked, the sound's words keep their room, so the name landing in the header moves nothing.
    if fields.isByEar {
      SoundAsText(
        cantListen: $cantListen, isAnswering: context.phase == .answering || state.isChecked,
        notes: fields.target.spelling, isSoundUnavailable: audio.isUnavailable
      )
      .opacity(state.isChecked ? 0 : 1)
      .disabled(state.isChecked)
      .accessibilityHidden(state.isChecked)
    }

    if fields.showsGuitar {
      GuitarMirror(pitches: shown, spell: spell, isChecked: state.showsAnswer)
    }
  }

  private func press(_ midi: Int) {
    let pitch = midi % MusicNotes.octave
    let next = KeyboardFretboard.toggle(pressed, pitch)
    pressed = next

    if next.contains(pitch) {
      audio.play([MusicSound(at: 0, midi: midi)], on: .piano)
    } else {
      audio.stop()
    }

    if KeyboardFretboardState(fields: fields, context: context).isInteraction {
      context.setAnswer(next.isEmpty ? nil : .notes(KeyboardFretboard.notes(of: next)))
    }
  }
}

private struct GuitarOnlyBoard: View {
  @ActivityState private var voicing: GuitarVoicing
  @ActivityState private var firstFret: Int
  @Binding var cantListen: Bool

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio

  init(
    fields: KeyboardFretboardFields, context: ActivityCanvasContext, audio: MusicAudio,
    cantListen: Binding<Bool>
  ) {
    self.fields = fields
    self.context = context
    self.audio = audio
    _cantListen = cantListen

    let initial = KeyboardFretboardState(fields: fields, context: context).initialPitches
    let voicing = KeyboardFretboard.voicing(for: initial) ?? Guitar.unplayed
    _voicing = ActivityState(wrappedValue: voicing, "voicing")
    _firstFret = ActivityState(
      wrappedValue: KeyboardFretboard.fretWindowStart(voicing), "firstFret")
  }

  var body: some View {
    let state = KeyboardFretboardState(fields: fields, context: context)
    let spell = state.spell
    let played = KeyboardFretboard.pitches(of: voicing)

    KeyboardFretboardHeader(
      fields: fields, heading: state.heading(shown: played),
      isRevealed: context.phase != .answering, notes: played.map(spell),
      onPlayTarget: cantListen
        ? nil : { audio.play(KeyboardFretboard.targetSound(fields.target), on: .guitar) },
      onHear: {
        audio.play(
          MusicSound.together(
            KeyboardFretboard.midis(of: voicing), gap: KeyboardFretboard.strumGap),
          on: .guitar)
      })

    GuitarFretboard(
      firstFret: firstFret, voicing: voicing, markOf: { markOf(string: $0, state: state) },
      nameOf: { MusicLabels.display(spell($0)) },
      onChange: { change(string: $0, fret: $1) }, isLocked: state.isChecked
    )
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Guitar strings", tableName: "ActivitiesMusic", comment: "VoiceOver name of the guitar neck"
      ))

    // Checked, the sound's words keep their room, so the name landing in the header moves nothing.
    if fields.isByEar {
      SoundAsText(
        cantListen: $cantListen, isAnswering: context.phase == .answering || state.isChecked,
        notes: fields.target.spelling, isSoundUnavailable: audio.isUnavailable
      )
      .opacity(state.isChecked ? 0 : 1)
      .disabled(state.isChecked)
      .accessibilityHidden(state.isChecked)
    }

    // Checked, the neck stays as played, its window locked.
    HStack {
      Button {
        firstFret -= 1
      } label: {
        Label {
          Text(
            "Lower frets", tableName: "ActivitiesMusic",
            comment: "Moves the guitar neck's window toward the nut")
        } icon: {
          Image(systemName: "chevron.left")
        }
        .labelStyle(.iconOnly)
      }
      .disabled(firstFret <= 1)

      Spacer()

      Text(fretWindow)
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)

      Spacer()

      Button {
        firstFret += 1
      } label: {
        Label {
          Text(
            "Higher frets", tableName: "ActivitiesMusic",
            comment: "Moves the guitar neck's window up the neck")
        } icon: {
          Image(systemName: "chevron.right")
        }
        .labelStyle(.iconOnly)
      }
      .disabled(firstFret >= Guitar.highestWindow)
    }
    .buttonStyle(.outline)
    .buttonBorderShape(.circle)
    .controlSize(.large)
    .disabled(state.isChecked)
    .announcesStatus(fretWindow)
  }

  private var fretWindow: String {
    String(
      localized: "Frets \(firstFret) to \(firstFret + Guitar.fretboardSpan - 1)",
      table: "ActivitiesMusic", locale: .appLanguage,
      comment: "Which frets of the guitar neck show, like “Frets 1 to 4”")
  }

  private func markOf(string: Int, state: KeyboardFretboardState) -> NoteMarkKind {
    guard state.showsAnswer, state.isInteraction, let fret = voicing[string] else {
      return .new
    }

    let pitch = Guitar.noteMidi(string: string, fret: fret) % MusicNotes.octave
    return fields.target.pitches.contains(pitch) ? .correct : .wrong
  }

  private func change(string: Int, fret: Int?) {
    guard !KeyboardFretboardState(fields: fields, context: context).isChecked else {
      return
    }

    var next = voicing
    next[string] = fret
    voicing = next

    if let fret {
      audio.play(
        [MusicSound(at: 0, midi: Guitar.noteMidi(string: string, fret: fret))], on: .guitar)
    }

    if KeyboardFretboardState(fields: fields, context: context).isInteraction {
      let midis = KeyboardFretboard.midis(of: next)
      context.setAnswer(midis.isEmpty ? nil : .notes(midis.map(MusicNotes.midiToNote)))
    }
  }
}

/// Found by ear, the target isn't named until it's answered.
private struct KeyboardFretboardHeader: View {
  let fields: KeyboardFretboardFields
  let heading: NoteTarget?
  let isRevealed: Bool
  let notes: [String]
  /// Nil while the learner can't listen: the sound's notes show as text instead.
  let onPlayTarget: (() -> Void)?
  let onHear: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      titles
      FlowLayout(spacing: 8) { buttons }
    }
    .announcesStatus(spokenNotes)
  }

  private var titles: some View {
    VStack(alignment: .leading, spacing: 2) {
      title
        .typeStyle(.body.weight(.semibold))

      Text(notes.isEmpty ? noNotes : notes.map(MusicLabels.display).joined(separator: ", "))
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .accessibilityLabel(Text(spokenNotes))
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private var spokenNotes: String {
    notes.isEmpty
      ? noNotes
      : String(
        localized: "On the keys: \(notes.map(MusicLabels.spoken).joined(separator: ", "))",
        table: "ActivitiesMusic", comment: "VoiceOver: the notes the instrument plays now")
  }

  @ViewBuilder
  private var buttons: some View {
    if fields.isByEar, let onPlayTarget {
      MusicSoundButton(
        title: Text(
          "Play the sound", tableName: "ActivitiesMusic",
          comment: "Plays the chord or notes to find by ear"),
        action: onPlayTarget)
    }

    // While the sound is a mystery there are two sounds to hear, so each button names its own.
    MusicSoundButton(
      title: fields.isByEar && !isRevealed
        ? Text("Hear your notes", tableName: "ActivitiesMusic")
        : Text("Hear it", tableName: "ActivitiesMusic", comment: "Plays the notes on the keys"),
      isDisabled: notes.isEmpty, action: onHear)
  }

  private var noNotes: String {
    String(
      localized: "No notes yet", table: "ActivitiesMusic",
      comment: "Nothing is pressed on the instrument")
  }

  private var title: Text {
    guard let heading else {
      return Text("Your notes", tableName: "ActivitiesMusic")
    }

    switch heading {
    case .chord(let root, let quality):
      return Text(MusicLabels.chord(root: root, quality: quality))
    case .notes(let notes):
      return Text(
        "\(notes.count) notes", tableName: "ActivitiesMusic",
        comment: "How many notes the target has, like “2 notes”")
    }
  }
}

/// A by-ear sound's notes in the order it plays them, for a learner who can't listen, and at once
/// when the sound can't play. "I can't listen now" holds for the rest of the day, as on main.
private struct SoundAsText: View {
  /// VoiceOver hears the notes as they appear, since focus stays on the button that showed them.
  static func spoken(_ notes: [String]) -> String {
    String(
      localized:
        "The sound plays: \(notes.map(MusicLabels.spoken).joined(separator: ", "))",
      table: "ActivitiesMusic",
      comment:
        "The notes a sound to find by ear plays, in order, for a learner who can't listen, like “The sound plays: G, C”"
    )
  }

  @Binding var cantListen: Bool

  let isAnswering: Bool
  let notes: [String]
  let isSoundUnavailable: Bool

  var body: some View {
    if cantListen || isSoundUnavailable {
      Text(
        "The sound plays: \(notes.map(MusicLabels.display).joined(separator: ", "))",
        tableName: "ActivitiesMusic",
        comment:
          "The notes a sound to find by ear plays, in order, for a learner who can't listen, like “The sound plays: G, C”"
      )
      .typeStyle(.body)
      .accessibilityLabel(Self.spoken(notes))
    }

    if isAnswering, cantListen || !isSoundUnavailable {
      CantListenButton(cantListen: cantListen) {
        cantListen.toggle()

        if cantListen {
          announcePolitely(Self.spoken(notes))
        }
      }
    }
  }
}

private struct GuitarMirror: View {
  let pitches: [Int]
  let spell: (Int) -> String
  let isChecked: Bool
  var caption: Text?

  var body: some View {
    if !pitches.isEmpty {
      let voicing = KeyboardFretboard.voicing(for: pitches)

      VStack(alignment: .leading, spacing: 8) {
        Divider()

        (caption ?? defaultCaption)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)

        if let voicing {
          GuitarFretboard(
            firstFret: KeyboardFretboard.fretWindowStart(voicing), voicing: voicing,
            markOf: { _ in isChecked ? .correct : .new },
            nameOf: { MusicLabels.display(spell($0)) })
        } else {
          Text(
            "These notes don't fit in one hand shape on the guitar.", tableName: "ActivitiesMusic",
            comment: "Under the piano when the pressed notes can't be played as one guitar shape"
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }
    }
  }

  private var defaultCaption: Text {
    MusicNotes.nameChord(pitches) == nil
      ? Text(
        "Same notes on guitar", tableName: "ActivitiesMusic",
        comment: "Above a guitar shape that plays the notes on the keys")
      : Text(
        "Same chord on guitar", tableName: "ActivitiesMusic",
        comment: "Above a guitar shape that plays the chord on the keys")
  }
}
