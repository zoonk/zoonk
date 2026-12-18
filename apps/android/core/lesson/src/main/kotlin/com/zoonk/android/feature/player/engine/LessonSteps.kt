package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.player.language.toExercise
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SimulationContent.Kind
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSlotsValue as Slots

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

private val EXPLAINING_KINDS = setOf(StepKind.Explanation, StepKind.WorkedExample)

private val QUESTION_KINDS = setOf(StepKind.Activity, StepKind.Check, StepKind.TypedAnswer)

private val WORD_BANK_KINDS = setOf(StepKind.FillBlank, StepKind.Listening, StepKind.Reading)

/**
 * Core's rule: these screens are read, never answered, so finishing doesn't wait for them. A screen the app can't show is passed
 * too, and completion names it as unplayable.
 */
private val READ_ONLY_KINDS =
    setOf(
        StepKind.Alphabet,
        StepKind.Explanation,
        StepKind.Hook,
        StepKind.Map,
        StepKind.Summary,
        StepKind.Unsupported,
        StepKind.Vocabulary,
        StepKind.WorkedExample,
    )

val LessonStep.isReadStep: Boolean
    get() =
        content is StepContent.Fact || kind in READ_KINDS ||
            (content as? StepContent.Simulation)?.content?.screen?.kind in listOf(Kind.WayBack, Kind.Rule)

/** The learner's own rule in a situation: never graded, it says what the sentence gives as it's built. */
val LessonStep.isSituationRule: Boolean
    get() = (content as? StepContent.Activity)?.frame?.let { it.template == "slots" && it.situation != null } == true

/** A situation rule whose every part comes prefilled is a sentence already, which the learner can keep as it is. */
val LessonStep.prefilledRule: LessonAnswer?
    get() {
        if (!isSituationRule) return null
        val slots = ((content as StepContent.Activity).content as? Slots)?.value?.fields?.slots ?: return null
        val ids = slots.map { it.initial ?: return null }
        return LessonAnswer.Activity(selectionAnswer(ids))
    }

val LessonStep.isLanguageStep: Boolean get() = content is StepContent.Language

/**
 * A spoken screen uses recording or listening. [Typed] displays a saved text answer.
 */
enum class SpokenMode { Speak, Listen, Typed }

/**
 * Main's `getGivenMode`, then its `getAnswerMode`: an answered spoken screen shows the way it was answered (said once something
 * was heard, typed, or heard instead) whatever today's choices are now; one still to answer follows them, heard instead when the
 * learner can't talk. Null on any other screen, and on one the learner can neither say nor hear today, which the lesson leaves out.
 */
fun LessonPlayerState.spokenMode(
    step: LessonStep,
    cantTalk: Boolean,
    cantListen: Boolean,
): SpokenMode? {
    val content = step.content as? StepContent.SpokenAnswer ?: return null
    val answer = answers[step.id]

    return when {
        results[step.id]?.heard != null -> SpokenMode.Speak
        answer is LessonAnswer.Spoken && answer.text.isNotEmpty() -> SpokenMode.Typed
        answer is LessonAnswer.Listening && content.listening != null -> SpokenMode.Listen
        !cantTalk -> SpokenMode.Speak
        !step.isUnspeakable(cantListen) -> SpokenMode.Listen
        else -> null
    }
}

/** A translation can still be read with listening off, but reading a dictation would give away its answer. */
fun LessonStep.isUnspeakable(cantListen: Boolean): Boolean {
    val content = content as? StepContent.SpokenAnswer ?: return false
    val sentence = content.listening?.toExercise()?.sentence ?: return true
    return sentence.readsItself && (cantListen || sentence.audioUrl == null)
}

/** The screen as it shows: a spoken screen heard instead is its listening exercise, as main's `ListeningInstead`. */
fun LessonPlayerState.shownStep(
    step: LessonStep,
    cantTalk: Boolean,
    cantListen: Boolean,
): LessonStep {
    val listening = (step.content as? StepContent.SpokenAnswer)?.listening
    if (listening == null || spokenMode(step, cantTalk, cantListen) != SpokenMode.Listen) return step
    return step.copy(content = StepContent.Language(StepKind.Listening, listening, wordHints = null))
}

val LessonStep.hasWordBank: Boolean get() = isLanguageStep && kind in WORD_BANK_KINDS

fun LessonStep.canSelfCorrect(answer: LessonAnswer?): Boolean =
    hasWordBank || (answer is LessonAnswer.Listening && (content as? StepContent.SpokenAnswer)?.listening != null)

val LessonStep.isRetryStep: Boolean get() = decision == null && kind in RETRY_KINDS

val LessonStep.isQuestionStep: Boolean get() = kind in QUESTION_KINDS

val LessonStep.isExplainingStep: Boolean get() = kind in EXPLAINING_KINDS

val LessonStep.isAnswerable: Boolean get() =
    when (val part = content) {
        is StepContent.Simulation -> part.content.screen.kind == Kind.Twist
        else -> decision == null && kind !in READ_ONLY_KINDS
    }

val LessonStep.hasExampleLineSlot: Boolean get() = (content as? StepContent.Explanation)?.content?.exampleLineSlot != null

/** Typed answers and spoken recordings wait for the server's grade; the rest are graded on the device. */
fun isServerGradedAnswer(
    answer: LessonAnswer,
    step: LessonStep,
): Boolean = step.kind == StepKind.TypedAnswer || (step.kind == StepKind.SpokenAnswer && answer is LessonAnswer.Spoken)

private fun isOtherSkill(
    a: LessonStep,
    b: LessonStep,
): Boolean = a.skillId != null && b.skillId != null && a.skillId != b.skillId

/** The explanations right after the question in view, up to the next question or another skill's. */
fun LessonPlayerState.explanationsAfter(): List<String> {
    val question = queue.getOrNull(position)?.let(steps::get)
    val following = queue.drop(position + 1)
    val firstOther =
        following.indexOfFirst { id ->
            val step = steps[id]
            step == null || !step.isExplainingStep || (question != null && isOtherSkill(question, step))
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
