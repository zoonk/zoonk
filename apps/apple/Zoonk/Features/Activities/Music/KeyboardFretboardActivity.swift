import SwiftUI

extension ActivityRenderer {
  static let keyboardFretboard = ActivityRenderer(
    template: "keyboardFretboard",
    saysMiss: true, grade: KeyboardFretboard.grade, canDraw: \.hasPlayableInstrument,
    explain: { (checked: ActivityChecked, fields: KeyboardFretboardFields) in
      let isInteraction = if case .interaction = checked.content.check { true } else { false }

      guard !checked.isCorrect, !fields.showsPiano, !fields.isMelody,
        isInteraction || fields.isByEar
      else {
        return nil
      }

      return AnyView(
        GuitarMirror(
          pitches: fields.expected,
          spell: KeyboardFretboard.spelling([fields.target, fields.start])))
    },
    canvas: { context, fields in
      KeyboardFretboardCanvas(fields: fields, context: context)
    }
  )
}

/// One instrument at a time: where the fields name both, it's the piano. The answer is the notes
/// pressed, graded by pitch class.
private struct KeyboardFretboardCanvas: View {
  @State private var audio = MusicAudio()
  @State private var cantListen = LessonTodayChoices.standard.isChosenToday(.cantListen)

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext

  var body: some View {
    MusicCanvas(audio: audio) {
      if isShown {
        ShownSound(fields: fields, context: context, audio: audio)
      } else if !isPlayed {
        ByEarChoice(fields: fields, context: context, audio: audio, canListen: canListen)
      } else if fields.showsPiano {
        PianoBoard(fields: fields, context: context, audio: audio, canListen: canListen)
      } else {
        GuitarBoard(fields: fields, context: context, audio: audio, canListen: canListen)
      }

      // Checked, the sound's words keep their room.
      if asksByEar, cantListen || audio.isUnavailable {
        SoundAsText(notes: fields.target.spelling)
          .opacity(context.phase.isChecked ? 0 : 1)
          .accessibilityHidden(context.phase.isChecked)
      }
    }
    .lessonAnswerOption(answerOption) {
      cantListen.toggle()
      LessonTodayChoices.standard.setChosenToday(.cantListen, cantListen)
      if cantListen {
        announcePolitely(SoundAsText.spoken(fields.target.spelling))
      }
    }
    .onChange(of: audio.isUnavailable) { _, isUnavailable in
      if asksByEar, isUnavailable, context.phase == .answering, !cantListen {
        announcePolitely(SoundAsText.spoken(fields.target.spelling))
      }
    }
    .onDisappear { audio.close() }
  }

  private var isPlayed: Bool {
    if case .interaction = context.check { true } else { false }
  }

  private var isShown: Bool {
    context.preview || context.phase == .explore || !(isPlayed || fields.isByEar)
  }

  private var asksByEar: Bool { !isShown && fields.isByEar }
  private var canListen: Bool { asksByEar && !cantListen }

  private var answerOption: LessonAnswerOption.Kind? {
    guard asksByEar, context.phase == .answering, cantListen || !audio.isUnavailable else {
      return nil
    }
    return cantListen ? .listen : .stopListening
  }
}

/// A sound to hear while its notes light one by one: to watch, to answer about or to explain.
private struct ShownSound: View {
  @State private var heard = HeardNotes()

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio

  private var shown: NoteTarget {
    context.preview ? fields.start ?? fields.target : fields.target
  }

  private var isTune: Bool { KeyboardFretboard.isTune(shown, start: nil) }

  private var voicing: GuitarVoicing {
    isTune
      ? Guitar.unplayed
      : KeyboardFretboard.voicing(for: shown.pitches, single: shown.written) ?? Guitar.unplayed
  }

  private var sound: [MusicSound] {
    if isTune { return KeyboardFretboard.targetSound(shown, byEar: fields.isByEar) }
    return fields.showsPiano
      ? KeyboardFretboard.shownSound(shown.pitches.map { KeyboardFretboard.keyboardFrom + $0 })
      : MusicSound.together(KeyboardFretboard.midis(of: voicing), gap: KeyboardFretboard.shownGap)
  }

  var body: some View {
    let spell = KeyboardFretboard.spelling([fields.target, fields.start])
    let name = KeyboardFretboard.name(of: shown.pitches, spell: spell)
    let notes = KeyboardFretboard.list(shown.pitches, spell: spell)
    let isAnswering = context.phase == .answering

    Group {
      if fields.showsPiano {
        PianoOctave(
          summary: KeyboardFretboard.pianoSummary(shown.pitches, spell: spell), marks: marks,
          spell: spell)
      } else {
        GuitarFretboard(
          firstFret: KeyboardFretboard.fretWindowStart(voicing), voicing: shape, spell: spell)
      }
    }
    .toolAction(context.preview && !heard.isDone ? .listen(isBusy: heard.isPlaying) : nil) {
      listen()
    }
    .toolSound(!context.preview && isAnswering) { listen() }
    .toolSaid(
      context.preview && heard.isDone
        ? .init(tone: .neutral, word: name, text: name == notes ? nil : notes) : nil
    ) { listen() }
    .onDisappear { heard.stop() }

    if context.phase == .explore {
      MusicSoundButton(title: Text("Play the sound", tableName: "ActivitiesMusic")) { listen() }
    }
  }

  private func listen() {
    audio.stop()
    audio.play(sound, on: fields.showsPiano ? .piano : .guitar)
    heard.start(sound)
  }

  private var marks: [Int: NoteMarkKind] {
    if context.preview, !heard.isPlaying, !heard.isDone { return [:] }
    let lit = heard.isPlaying ? Array(shown.pitches.prefix(heard.count)) : shown.pitches
    return Dictionary(
      lit.map { (KeyboardFretboard.keyboardFrom + $0, .new) }, uniquingKeysWith: { $1 })
  }

  /// What the neck shows while its sound plays, and at rest.
  private var shape: GuitarVoicing {
    if isTune {
      // Two notes of a tune can share a string, so at rest only a lone one can show.
      let alone = sound.count == 1 && !context.preview ? sound.first : nil
      let last = heard.count > 0 ? sound[min(heard.count, sound.count) - 1] : alone
      return KeyboardFretboard.fret(of: last?.midi)
    }
    guard heard.isPlaying else { return voicing }
    let lit = Set(voicing.indices.filter { voicing[$0] != nil }.prefix(heard.count))
    return voicing.enumerated().map { string, fret in
      guard let fret, fret > 0 else { return fret }
      return lit.contains(string) ? fret : 0
    }
  }
}

/// A sound named by ear from choices needs no instrument to play, only the sound.
private struct ByEarChoice: View {
  @State private var hasHeard = false

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio
  let canListen: Bool

  var body: some View {
    let isAnswering = context.phase == .answering && canListen

    // The options under it are the answer, so the bar goes on holding the sound.
    Color.clear.frame(height: 0)
      .toolAction(isAnswering && (!hasHeard || context.answersOnTouch) ? .listen() : nil) { play() }
      .toolSound(isAnswering && hasHeard && !context.answersOnTouch) { play() }
  }

  private func play() {
    hasHeard = true
    audio.stop()
    audio.play(
      KeyboardFretboard.targetSound(fields.target, byEar: fields.isByEar),
      on: fields.showsPiano ? .piano : .guitar)
  }
}

/// Playing on either instrument: the learner's notes sound, and once they've rung they're checked.
/// By ear, the sound to find comes first.
private struct PlaysNotes: ViewModifier {
  @State private var hasHeard: Bool
  @State private var trying: UUID?
  @Binding private var isBusy: Bool

  let context: ActivityCanvasContext
  let canListen: Bool
  /// Nil until there's a whole sound to play.
  let answer: ActivityAnswer?
  let sound: [MusicSound]
  /// What the learner's notes are called; a tune has no name to give.
  let name: String?
  let listen: () -> Void
  let play: () -> Void

  init(
    context: ActivityCanvasContext, canListen: Bool, answer: ActivityAnswer?, sound: [MusicSound],
    name: String?, isBusy: Binding<Bool>, listen: @escaping () -> Void, play: @escaping () -> Void
  ) {
    self.context = context
    self.canListen = canListen
    self.answer = answer
    self.sound = sound
    self.name = name
    self.listen = listen
    self.play = play
    _isBusy = isBusy
    _hasHeard = State(initialValue: context.answer != nil)
  }

  private var isAnswering: Bool { context.phase == .answering }
  private var asksToListen: Bool { isAnswering && canListen && !hasHeard }

  func body(content: Content) -> some View {
    content
      .toolAction(action) {
        if asksToListen {
          hasHeard = true
          listen()
        } else {
          isBusy = true
          play()
          trying = UUID()
        }
      }
      .toolSound(isAnswering && canListen && hasHeard, listen: listen)
      .toolSaid(context.missed ? .init(word: name, text: context.lastHint) : nil)
      .task(id: trying) {
        guard trying != nil else { return }
        try? await Task.sleep(for: .seconds(MusicSound.time(sound)))
        guard !Task.isCancelled else { return }
        trying = nil
        isBusy = false
        if let answer { context.complete(answer) }
      }
  }

  private var action: ToolInBar.Action? {
    guard isAnswering else { return nil }
    if asksToListen { return .listen() }
    return .init(
      title: LocalizedStringResource(
        "Play it", table: "ActivitiesMusic",
        comment: "[instrument] Plays the notes the learner put on a piano or guitar."),
      plays: true, isBusy: isBusy, isDisabled: answer == nil)
  }
}

/// One octave to play on. Its sound is judged when the learner plays it, not while they look for it.
private struct PianoBoard: View {
  @ActivityState private var slots: [Int?]
  @State private var isBusy = false
  @State private var touched = false
  @State private var hasListened = false

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio
  let canListen: Bool

  init(
    fields: KeyboardFretboardFields, context: ActivityCanvasContext, audio: MusicAudio,
    canListen: Bool
  ) {
    self.fields = fields
    self.context = context
    self.audio = audio
    self.canListen = canListen
    let pitches = KeyboardFretboard.initialPitches(answer: context.answer, fields: fields)
    _slots = ActivityState(
      wrappedValue: fields.isMelody
        ? KeyboardFretboard.tuneSlots(fields.expected.count, pitches) : pitches, "notes")
  }

  private var target: [Int] { fields.target.pitches }
  private var pressed: [Int] { slots.compactMap(\.self) }
  private var midis: [Int] { pressed.map { KeyboardFretboard.keyboardFrom + $0 } }
  private var isWhole: Bool { !pressed.isEmpty && pressed.count == slots.count }

  private var sound: [MusicSound] {
    fields.isMelody
      ? KeyboardFretboard.melody(midis)
      : MusicSound.together(midis, gap: KeyboardFretboard.chordGap)
  }

  private var answer: ActivityAnswer? {
    isWhole ? .notes(KeyboardFretboard.notes(of: pressed)) : nil
  }

  private var marks: [Int: NoteMarkKind] {
    if fields.isMelody { return [:] }
    return context.phase.isChecked
      ? KeyboardFretboard.checkedMarks(expected: fields.expected, pressed: pressed)
      : KeyboardFretboard.answeringMarks(
        pressed: pressed, start: fields.start?.pitches ?? [], target: target,
        missed: context.missed)
  }

  private var spell: @Sendable (Int) -> String {
    KeyboardFretboard.spelling([fields.target, fields.start])
  }

  private var summary: String { KeyboardFretboard.pianoSummary(pressed, spell: spell) }

  private var onPress: ((Int) -> Void)? {
    context.phase.isChecked ? nil : { press($0) }
  }

  var body: some View {
    instrument
      .modifier(
        PlaysNotes(
          context: context, canListen: canListen, answer: answer, sound: sound,
          name: fields.isMelody ? nil : KeyboardFretboard.name(of: pressed, spell: spell),
          isBusy: $isBusy,
          listen: {
            audio.stop()
            audio.play(
              KeyboardFretboard.targetSound(fields.target, byEar: fields.isByEar), on: .piano)
            hasListened = true
          },
          play: {
            touched = true
            audio.stop()
            audio.play(sound, on: .piano)
          })
      )
      .announcesStatus(context.phase == .answering ? summary : nil)
  }

  private var instrument: some View {
    VStack(alignment: .leading, spacing: 12) {
      if fields.isMelody {
        NoteSlots(
          notes: slots, isLocked: isBusy || context.phase.isChecked,
          markOf: { KeyboardFretboard.mark($0, at: $1, target: target, shows: showsMarks) },
          nameOf: spell
        ) { index in update(KeyboardFretboard.emptying(slots, at: index)) }
      }

      PianoOctave(
        summary: summary, marks: marks, spell: spell,
        isPressed: { !fields.isMelody && pressed.contains($0 % MusicNotes.octave) },
        onPress: onPress
      )
      .disabled(isBusy)
      .overlay {
        if showsHand {
          GeometryReader { box in
            ToolHand(
              through: [
                CGPoint(x: box.size.width * 0.38, y: 0), CGPoint(x: box.size.width * 0.73, y: 0),
              ], isChoice: true
            )
            .offset(x: box.size.width * 0.05, y: box.size.height * 0.52)
          }
        }
      }
    }
  }

  private var showsMarks: Bool { context.missed || context.phase.isChecked }

  private var showsHand: Bool {
    context.phase == .answering && context.answer == nil && !touched
      && (hasListened || !canListen)
  }

  private func press(_ midi: Int) {
    let pitch = midi % MusicNotes.octave
    touched = true

    if fields.isMelody || !pressed.contains(pitch) {
      audio.play([MusicSound(at: 0, midi: midi)], on: .piano)
    } else {
      audio.stop()
    }

    update(
      fields.isMelody
        ? KeyboardFretboard.filling(slots, with: pitch)
        : KeyboardFretboard.press(
          pitch, in: pressed, start: fields.start?.pitches ?? [], target: target))
  }

  private func update(_ next: [Int?]) {
    slots = next
    context.setAnswer(answer)
  }
}

/// The neck to play on. Its sound is judged when the learner plays it, not while they look for it.
private struct GuitarBoard: View {
  @ActivityState private var melody: [Int?]
  @ActivityState private var voicing: GuitarVoicing
  @State private var firstFret: Int
  @State private var isBusy = false
  @State private var touched = false
  @State private var hasListened = false

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio
  let canListen: Bool
  /// Where the neck opens: the sound can be played there, so its other frets are rarely needed.
  private let neededFret: Int

  init(
    fields: KeyboardFretboardFields, context: ActivityCanvasContext, audio: MusicAudio,
    canListen: Bool
  ) {
    self.fields = fields
    self.context = context
    self.audio = audio
    self.canListen = canListen

    let saved = context.answer?.notes ?? []
    _melody = ActivityState(
      wrappedValue: fields.isMelody
        ? KeyboardFretboard.tuneSlots(
          fields.expected.count, saved.compactMap { MusicNotes.noteToMidi($0) }) : [], "melody")
    let loose = Guitar.tuning.map { _ in 0 as Int? }
    _voicing = ActivityState(
      wrappedValue: fields.isMelody
        ? Guitar.unplayed
        : KeyboardFretboard.voicing(
          for: KeyboardFretboard.initialPitches(answer: context.answer, fields: fields),
          single: saved.first ?? fields.start?.written) ?? loose, "voicing")

    let needed =
      fields.isMelody
      ? KeyboardFretboard.fret(
        of: KeyboardFretboard.targetSound(fields.target).map(\.midi).max())
      : KeyboardFretboard.voicing(for: fields.target.pitches, single: fields.target.written)
    neededFret = KeyboardFretboard.fretWindowStart(needed)
    _firstFret = State(initialValue: neededFret)
  }

  private var midis: [Int] {
    fields.isMelody ? melody.compactMap(\.self) : KeyboardFretboard.midis(of: voicing)
  }

  private var answer: ActivityAnswer? {
    guard !midis.isEmpty, !fields.isMelody || midis.count == melody.count else { return nil }
    return .notes(midis.map(MusicNotes.midiToNote))
  }

  private var sound: [MusicSound] {
    fields.isMelody
      ? KeyboardFretboard.melody(midis)
      : MusicSound.together(midis, gap: KeyboardFretboard.strumGap)
  }

  private var showsMarks: Bool { context.missed || context.phase.isChecked }

  var body: some View {
    let spell = KeyboardFretboard.spelling([fields.target, fields.start])
    let played =
      fields.isMelody
      ? midis.map { $0 % MusicNotes.octave } : KeyboardFretboard.pitches(of: voicing)
    let isLocked = isBusy || context.phase.isChecked

    Group {
      if fields.isMelody {
        NoteSlots(
          notes: melody, isLocked: isLocked,
          markOf: {
            KeyboardFretboard.mark($0, at: $1, target: fields.target.pitches, shows: showsMarks)
          },
          nameOf: { spell($0 % MusicNotes.octave) }
        ) { index in
          melody = KeyboardFretboard.emptying(melody, at: index)
          context.setAnswer(answer)
        }
      }

      GuitarFretboard(
        firstFret: firstFret, voicing: voicing, markOf: markOf, spell: spell, onChange: press,
        isLocked: isLocked, isMelody: fields.isMelody
      )
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text("Guitar strings", tableName: "ActivitiesMusic"))
      .overlay {
        if showsHand {
          GeometryReader { box in
            ToolHand(through: [CGPoint(x: 70, y: 88), CGPoint(x: 140, y: 176)], isChoice: true)
              .offset(x: box.size.width / 3, y: 36)
          }
        }
      }

      if neededFret > 1 {
        FretWindow(firstFret: $firstFret, isLocked: context.phase.isChecked)
      }
    }
    .modifier(
      PlaysNotes(
        context: context, canListen: canListen, answer: answer, sound: sound,
        name: fields.isMelody ? nil : KeyboardFretboard.name(of: played, spell: spell),
        isBusy: $isBusy,
        listen: {
          audio.stop()
          audio.play(
            KeyboardFretboard.targetSound(fields.target, byEar: fields.isByEar), on: .guitar)
          hasListened = true
        },
        play: {
          touched = true
          audio.stop()
          audio.play(sound, on: .guitar)
        }))
  }

  private var showsHand: Bool {
    context.phase == .answering && context.answer == nil && !touched
      && (hasListened || !canListen)
  }

  /// A try marks only what doesn't belong.
  private func markOf(_ string: Int) -> NoteMarkKind {
    guard !fields.isMelody, showsMarks, let fret = voicing[string] else { return .new }
    let pitch = Guitar.noteMidi(string: string, fret: fret) % MusicNotes.octave
    guard fields.expected.contains(pitch) else { return .wrong }
    return context.phase.isChecked ? .correct : .new
  }

  private func press(string: Int, fret: Int?) {
    touched = true

    if let fret {
      let midi = Guitar.noteMidi(string: string, fret: fret)
      audio.play([MusicSound(at: 0, midi: midi)], on: .guitar)

      if fields.isMelody {
        voicing = Guitar.unplayed
        voicing[string] = fret
        melody = KeyboardFretboard.filling(melody, with: midi)
      }
    }
    if !fields.isMelody { voicing[string] = fret }
    context.setAnswer(answer)
  }
}

/// The octave, its marks named and spoken in the learner's language.
private struct PianoOctave: View {
  let summary: String
  let marks: [Int: NoteMarkKind]
  let spell: (Int) -> String
  var isPressed: (Int) -> Bool = { _ in false }
  var onPress: ((Int) -> Void)?

  var body: some View {
    PianoKeyboard(
      from: KeyboardFretboard.keyboardFrom, to: KeyboardFretboard.keyboardTo,
      label: onPress == nil ? summary : String(localized: "Piano keys", table: "ActivitiesMusic"),
      marks: marks, nameOf: { MusicLabels.display(spell($0)) },
      spokenNameOf: { MusicLabels.spoken(spell($0)) }, isPressed: isPressed, onPress: onPress)
  }
}

/// The notes of a tune, in order: as many places as it has, filled as the learner plays. Pressing a
/// note takes it out, and the next one played goes there.
private struct NoteSlots: View {
  @ScaledMetric(relativeTo: .body) private var width = 48

  let notes: [Int?]
  let isLocked: Bool
  let markOf: (Int?, Int) -> ActivityTileMark
  let nameOf: (Int) -> String
  let remove: (Int) -> Void

  var body: some View {
    FlowLayout(spacing: 6, alignment: .center) {
      ForEach(notes.indices, id: \.self) { index in
        if let note = notes[index] {
          Button {
            remove(index)
          } label: {
            Text(verbatim: MusicLabels.display(nameOf(note)))
          }
          .buttonStyle(ActivityTileStyle(mark: markOf(note, index), isCompact: true))
          .frame(minWidth: width)
          .fixedSize()
          .allowsHitTesting(!isLocked)
          .accessibilityLabel(
            Text(
              "Take out \(MusicLabels.spoken(nameOf(note)))", tableName: "ActivitiesMusic",
              comment:
                "VoiceOver name of a note the learner put in a tune: pressing it takes the note out."
            ))
        } else {
          RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
            .strokeBorder(Color(.border), style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
            .frame(width: width, height: 44)
            .accessibilityElement()
            .accessibilityLabel(
              Text(
                "Empty", tableName: "ActivitiesMusic",
                comment: "VoiceOver name of a place in a tune with no note in it yet"))
        }
      }
    }
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text("Your notes", tableName: "ActivitiesMusic"))
  }
}

/// For a sound past the first frets, the only one that needs the rest of the neck.
private struct FretWindow: View {
  @Binding var firstFret: Int
  let isLocked: Bool

  private var title: String {
    String(
      localized: "Frets \(firstFret) to \(firstFret + Guitar.fretboardSpan - 1)",
      table: "ActivitiesMusic", locale: .appLanguage)
  }

  var body: some View {
    HStack {
      Button {
        firstFret -= 1
      } label: {
        Label {
          Text("Lower frets", tableName: "ActivitiesMusic")
        } icon: {
          Image(systemName: "chevron.left")
        }
        .labelStyle(.iconOnly)
      }
      .disabled(firstFret <= 1)

      Spacer()

      Text(title)
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)

      Spacer()

      Button {
        firstFret += 1
      } label: {
        Label {
          Text("Higher frets", tableName: "ActivitiesMusic")
        } icon: {
          Image(systemName: "chevron.right")
        }
        .labelStyle(.iconOnly)
      }
      .disabled(firstFret >= Guitar.highestWindow)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
    .disabled(isLocked)
    .announcesStatus(title)
  }
}

/// A by-ear sound's notes in the order it plays them, for a learner who can't listen, and at once
/// when the sound can't play. "I can't listen now" holds for the rest of the day, as on main.
private struct SoundAsText: View {
  static func spoken(_ notes: [String]) -> String {
    String(
      localized:
        "The sound plays: \(notes.map(MusicLabels.spoken).joined(separator: ", "))",
      table: "ActivitiesMusic"
    )
  }

  let notes: [String]

  var body: some View {
    Text(
      "The sound plays: \(notes.map(MusicLabels.display).joined(separator: ", "))",
      tableName: "ActivitiesMusic"
    )
    .typeStyle(.body)
    .accessibilityLabel(Self.spoken(notes))
  }
}

/// One shape for the answer, for Explain.
private struct GuitarMirror: View {
  let pitches: [Int]
  let spell: (Int) -> String

  var body: some View {
    if !pitches.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        Divider()

        Text("One way to play the answer", tableName: "ActivitiesMusic")
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)

        if let voicing = KeyboardFretboard.voicing(for: pitches) {
          GuitarFretboard(
            firstFret: KeyboardFretboard.fretWindowStart(voicing), voicing: voicing,
            markOf: { _ in .correct }, spell: spell)
        } else {
          Text(
            "These notes don’t fit in one hand shape on the guitar.", tableName: "ActivitiesMusic"
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }
    }
  }
}
