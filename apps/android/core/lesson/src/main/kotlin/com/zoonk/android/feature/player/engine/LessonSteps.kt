package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.language.ReadingPromptWord
import com.zoonk.android.feature.player.language.toExercise
import com.zoonk.android.feature.player.model.LanguageExercise
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.api.models.LessonExercise
import com.zoonk.api.models.LessonExerciseReading

private val READ_KINDS =
    setOf(
        StepKind.Alphabet,
        StepKind.Explanation,
        StepKind.Map,
        StepKind.Summary,
        StepKind.Unsupported,
        StepKind.Vocabulary,
        StepKind.WorkedExample,
    )

private val RETRY_KINDS = setOf(StepKind.Activity, StepKind.Check)

/** The lines a language lesson asks for. A match board isn't one: it's put right as it's played. */
private val LINE_KINDS =
    setOf(
        StepKind.FillBlank,
        StepKind.Listening,
        StepKind.MultipleChoice,
        StepKind.Reading,
        StepKind.Reply,
        StepKind.SpokenAnswer,
        StepKind.Translation,
        StepKind.TypedAnswer,
    )

private val EXPLAINING_KINDS = setOf(StepKind.Explanation, StepKind.WorkedExample)

private val QUESTION_KINDS = setOf(StepKind.Activity, StepKind.Check, StepKind.TypedAnswer)

private val WORD_BANK_KINDS = setOf(StepKind.FillBlank, StepKind.Listening, StepKind.Reading, StepKind.Reply)

/**
 * Core's rule: these screens are read, never answered, so finishing doesn't wait for them. A screen the app can't show is passed
 * too, and completion names it as unplayable.
 */
private val READ_ONLY_KINDS = READ_KINDS + StepKind.Hook

val LessonStep.isReadStep: Boolean
    get() = content is StepContent.Fact || kind in READ_KINDS

val LessonStep.isLanguageStep: Boolean get() = content is StepContent.Language

/**
 * A spoken screen uses recording or listening, or tiles for a line from memory ([Build]). [Typed] displays a saved text answer.
 */
enum class SpokenMode { Speak, Listen, Build, Typed }

/**
 * An answered spoken screen keeps the way it was answered, whatever today's choices are now. A line asked again isn't asked aloud
 * while there's another way to ask it: one missed from memory is built from tiles, since what went wrong may have been the sound, and any other was missed by
 * ear. Null on any other screen, and on one
 * the learner can neither say nor hear today, which the lesson leaves out.
 */
fun LessonPlayerState.spokenMode(
    step: LessonStep,
    cantTalk: Boolean,
    cantListen: Boolean,
): SpokenMode? {
    val content = step.content as? StepContent.SpokenAnswer ?: return null
    val answer = answers[step.id]
    val comesBack = isReturn && currentStep?.id == step.id

    return when {
        results[step.id]?.heard != null || answer == LessonAnswer.Said -> SpokenMode.Speak
        answer is LessonAnswer.Spoken && answer.text.isNotEmpty() -> SpokenMode.Typed
        answer is LessonAnswer.Listening && content.listening != null -> SpokenMode.Listen
        answer is LessonAnswer.Reading && content.building != null -> SpokenMode.Build
        comesBack && content.building != null -> SpokenMode.Build
        comesBack && !step.isUnspeakable(cantListen) -> SpokenMode.Listen
        !cantTalk -> SpokenMode.Speak
        content.building != null -> SpokenMode.Build
        !step.isUnspeakable(cantListen) -> SpokenMode.Listen
        else -> null
    }
}

/** A translation can still be read with listening off, but reading a dictation would give away its answer. */
fun LessonStep.isUnspeakable(cantListen: Boolean): Boolean {
    val content = content as? StepContent.SpokenAnswer ?: return false
    if (content.building != null) return false
    val sentence = content.listening?.toExercise()?.sentence ?: return true
    return sentence.readsItself && (cantListen || sentence.audioUrl == null)
}

fun LessonPlayerState.shownStep(
    step: LessonStep,
    cantTalk: Boolean,
    cantListen: Boolean,
): LessonStep {
    val spoken = step.content as? StepContent.SpokenAnswer ?: return step
    val exercise =
        when (spokenMode(step, cantTalk, cantListen)) {
            SpokenMode.Listen -> spoken.listening?.let { StepContent.Language(StepKind.Listening, it, wordHints = null) }
            SpokenMode.Build -> spoken.building?.let { StepContent.Language(StepKind.Reading, it, wordHints = null) }
            else -> null
        }
    return exercise?.let { step.copy(content = it) } ?: step
}

/** The same line built from tiles: what a learner who can't talk answers when it's from memory. */
private val StepContent.SpokenAnswer.building: LanguageExercise?
    get() {
        val tiles = fromMemory?.tiles ?: return null
        val line = (listening as? LessonExercise.LessonExerciseListeningValue)?.value ?: return null
        return LessonExercise.LessonExerciseReadingValue(
            LessonExerciseReading(
                content = line.content,
                fillBlankOptions = line.fillBlankOptions,
                id = line.id,
                kind = LessonExerciseReading.Kind.READING,
                matchColumnsRightItems = line.matchColumnsRightItems,
                position = line.position,
                // The meaning alone: its words' own translations would hand over the word asked for.
                readingPromptWords = listOfNotNull(line.sentence?.let { ReadingPromptWord(translation = null, word = it.translation) }),
                sentence = line.sentence,
                sentenceWordOptions = line.sentenceWordOptions,
                translationOptions = line.translationOptions,
                vocabularyOptions = line.vocabularyOptions,
                word = line.word,
                wordBankOptions = tiles,
            ),
        )
    }

/** Every word of a line from memory, for the bar that covers it. */
val StepContent.SpokenAnswer.coveredWords: List<String>
    get() {
        val line = (listening as? LessonExercise.LessonExerciseListeningValue)?.value
        return line?.sentenceWordOptions?.map { it.word } ?: content.targetText.split(" ")
    }

val LessonStep.hasWordBank: Boolean get() = isLanguageStep && kind in WORD_BANK_KINDS

fun LessonStep.canSelfCorrect(answer: LessonAnswer?): Boolean =
    hasWordBank ||
        isHeard ||
        ((answer is LessonAnswer.Listening || answer is LessonAnswer.Reading) && (content as? StepContent.SpokenAnswer)?.listening != null)

/**
 * Whether a miss brings this screen back at the end, as core decides it. A drawn board never comes back: the learner already put
 * it right. Neither does a line said while reading it, only one said from memory.
 */
private fun LessonStep.comesBack(
    answer: LessonAnswer?,
    targetLanguage: String?,
): Boolean {
    if (kind in RETRY_KINDS) return !isDrawnBoard
    if (targetLanguage == null || kind !in LINE_KINDS) return false
    val spoken = content as? StepContent.SpokenAnswer ?: return true
    return spoken.fromMemory != null || canSelfCorrect(answer)
}

fun LessonPlayerState.comesBack(stepId: String): Boolean = steps[stepId]?.comesBack(answers[stepId], targetLanguage) == true

/** What a missed line asks when it comes back: one said from memory is built, and one read is heard. */
private val LessonStep.returnedQuestion: Pair<StepKind, String>?
    get() {
        val (kind, exercise) =
            when (val content = content) {
                is StepContent.SpokenAnswer -> {
                    (if (content.fromMemory == null) StepKind.Listening else StepKind.Reading) to content.listening
                }

                is StepContent.Language -> {
                    content.kind to content.exercise
                }

                else -> {
                    return null
                }
            }
        if (kind != StepKind.Listening && kind != StepKind.Reading) return null
        return exercise?.toExercise()?.sentence?.let { kind to it.sentence }
    }

/** A line missed both built and said would come back as one question asked twice in a row. */
fun LessonStep.returnsAsAny(others: List<LessonStep>): Boolean {
    val asked = returnedQuestion ?: return false
    return others.any { it.returnedQuestion == asked }
}

/** The missed screens still waiting to be asked again. */
internal val LessonPlayerState.returnsAhead: List<LessonStep>
    get() = retried.filter { queue.lastIndexOf(it) > position }.mapNotNull(steps::get)

/** Whether a missed screen hasn't been asked again since, from its answers, oldest first. Tiles are first put right in place. */
private fun LessonStep.awaitsReturn(tries: List<RunAnswer>): Boolean {
    val first = tries.firstOrNull() ?: return false
    return !first.isCorrect && tries.size <= if (!isHeard && canSelfCorrect(first.answer)) 2 else 1
}

enum class SecondTurn { Owed, Played }

/**
 * Whether a missed screen has already been asked again, or null for one that never is. [answers]: the ones the run has for it,
 * oldest first.
 */
fun LessonStep.secondTurn(
    answers: List<RunAnswer>,
    targetLanguage: String?,
): SecondTurn? {
    val tries = answers.filterNot { it.result.disputed }
    val first = tries.firstOrNull() ?: return null
    val isMiss = first.counted && !first.isCorrect && !(practice != null && first.result.isCorrect)
    if (!isMiss || !comesBack(first.answer, targetLanguage)) return null
    return if (awaitsReturn(tries)) SecondTurn.Owed else SecondTurn.Played
}

/** Whether a right answer settled this screen, so the server records no more on it. */
fun LessonStep.isSettled(tries: List<RunAnswer>): Boolean = tries.any(RunAnswer::isCorrect) && !awaitsReturn(tries)

/** The question in view came back after a miss. */
val LessonPlayerState.isReturn: Boolean
    get() = quickCheck == null && original == null && queue.indexOf(currentStep?.id) < position

val LessonStep.isQuestionStep: Boolean get() = kind in QUESTION_KINDS

val LessonStep.isExplainingStep: Boolean get() = kind in EXPLAINING_KINDS

val LessonStep.isAnswerable: Boolean get() = kind !in READ_ONLY_KINDS

val LessonStep.hasExampleLineSlot: Boolean get() = (content as? StepContent.Explanation)?.content?.exampleLineSlot != null

/** The explanations right after the question in view, up to the next question or another skill's. */
fun LessonPlayerState.explanationsAfter(): List<String> {
    val question = queue.getOrNull(position)?.let(steps::get)
    val following = queue.drop(position + 1)
    val firstOther =
        following.indexOfFirst { id ->
            val step = steps[id]
            step == null || !step.isExplainingStep || (question != null && !isSameSkill(question.skillId, step.skillId))
        }

    return if (firstOther == -1) following else following.take(firstOther)
}

/** "I already know this": every check not already answered right on its first try. */
fun LessonPlayerState.quickCheckQueue(): List<String> =
    queue.filter { id -> steps[id]?.kind == StepKind.Check && firstVerdicts[id] != true }.distinct()

private val NUMBER_ANSWER =
    Regex("""^(?:\p{Lu}{0,3}\p{Sc}\s?)?[+\-−]?\d[\d.,\s]*(?:\s?[\p{L}%°Ωµ/²³]{1,6})?$""")

/** An answer made only of numbers (a price, a measure) takes a number field and has no way out. */
fun isNumberAnswer(acceptedAnswers: List<String>?): Boolean =
    !acceptedAnswers.isNullOrEmpty() && acceptedAnswers.all { NUMBER_ANSWER.matches(it.trim()) }

/** Own words, which "Can't write now" leaves out; a number answer stays. */
val LessonStep.isWritingStep: Boolean
    get() {
        val typed = content as? StepContent.TypedAnswer ?: return false
        return !isNumberAnswer(typed.content.acceptedAnswers)
    }

fun DaySkill.leavesOut(step: LessonStep): Boolean =
    when (this) {
        DaySkill.Writing -> step.isWritingStep
        is DaySkill.Speaking -> step.isUnspeakable(cantListen)
    }
