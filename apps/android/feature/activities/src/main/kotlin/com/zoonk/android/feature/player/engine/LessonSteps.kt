package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind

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

private val SELF_CORRECT_KINDS = setOf(StepKind.FillBlank, StepKind.Listening, StepKind.Reading)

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
    get() = content is StepContent.Fact || kind in READ_KINDS

val LessonStep.isLanguageStep: Boolean get() = content is StepContent.Language

/**
 * How a spoken screen is answered: said into the recorder or heard instead. [Typed] only shows an answer already typed, which
 * older apps offered; a screen is never typed now.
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
    val canListen = content.listening != null

    return when {
        results[step.id]?.heard != null -> SpokenMode.Speak
        answer is LessonAnswer.Spoken && answer.text.isNotEmpty() -> SpokenMode.Typed
        answer is LessonAnswer.Listening && canListen -> SpokenMode.Listen
        !cantTalk -> SpokenMode.Speak
        canListen && !cantListen -> SpokenMode.Listen
        else -> null
    }
}

/** A spoken screen the learner can't say today and can't hear instead: it has no listening, or they can't listen either. */
fun LessonStep.isUnspeakable(cantListen: Boolean): Boolean {
    val content = content as? StepContent.SpokenAnswer ?: return false
    return content.listening == null || cantListen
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

val LessonStep.canSelfCorrect: Boolean get() = isLanguageStep && kind in SELF_CORRECT_KINDS

val LessonStep.isRetryStep: Boolean get() = kind in RETRY_KINDS

val LessonStep.isQuestionStep: Boolean get() = kind in QUESTION_KINDS

val LessonStep.isExplainingStep: Boolean get() = kind in EXPLAINING_KINDS

val LessonStep.isAnswerable: Boolean get() = kind !in READ_ONLY_KINDS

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
