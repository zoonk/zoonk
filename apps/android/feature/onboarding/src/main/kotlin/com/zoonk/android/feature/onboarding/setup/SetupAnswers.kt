package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.api.ApiJson
import com.zoonk.api.ApiRequestJson
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingStep
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject

/**
 * Where the learner is in the setup and the answers on their way: an answer shows the next screen at once and goes out
 * behind it, one at a time and in the order given (main's `answered-step.ts`, whose cases its tests share).
 */
@Serializable
internal data class SetupFlow(
    val goalId: String,
    val current: PathOnboardingStep? = null,
    val history: List<PathOnboardingStep> = emptyList(),
    /** The server's last word: it still lists the steps whose answers are on their way. */
    val steps: List<PathOnboardingStep> = emptyList(),
    val queue: AnswerQueue = AnswerQueue(),
    /** Answered on an earlier visit: Back returns to them, and no count the learner is told now has them. */
    val before: List<PathOnboardingStep> = emptyList(),
)

/** An answer on its way to the server; [skipsProfile] for Skip all, which answers every question about the learner. */
@Serializable
internal data class QueuedAnswer(
    val id: Int,
    @Serializable(with = AnswerInputJson::class) val input: PathOnboardingAnswerInput,
    val step: PathOnboardingStep,
    val skipsProfile: Boolean = false,
)

/** A refused answer is back on its question, with what was sent and why it wasn't taken. */
@Serializable
internal data class RefusedAnswer(
    val answer: QueuedAnswer,
)

@Serializable
internal data class AnswerQueue(
    val answers: List<QueuedAnswer> = emptyList(),
    /** A save that didn't reach the server: nothing is sent until the learner tries again or answers on. */
    val failed: Boolean = false,
    /** Saves in a row that didn't go through, so the second says it's still failing. */
    val failures: Int = 0,
    /**
     * The latest answer to each question this visit, saved or not: a screen Back reopens shows it. Answers about the
     * learner stay out: their screens keep their own drafts, which leave out what's sensitive.
     */
    val given: List<QueuedAnswer> = emptyList(),
    val nextId: Int = 1,
    val refused: RefusedAnswer? = null,
    /** The answer out now; one at a time, the oldest first. */
    val sending: Int? = null,
    /** An answer that decides what follows: its screen stays until it's saved. */
    val waitingOn: Int? = null,
) {
    /** The oldest answer to send now, or null while one is out, a save failed or a refusal holds the rest. */
    val toSend: QueuedAnswer?
        get() =
            when {
                sending != null || failed -> null

                // A refusal holds the answers after it, but not one the learner went Back to and waits on.
                refused != null -> answers.find { it.id == waitingOn }

                else -> answers.firstOrNull()
            }
}

/** These read the server, so they open on their loading state until every answer before them is saved. */
private val GATES = setOf(PathOnboardingStep.PLACEMENT, PathOnboardingStep.PLAN)

internal val PathOnboardingStep.isGate get() = this in GATES

private fun List<QueuedAnswer>.covers(step: PathOnboardingStep) =
    any {
        it.step == step || (it.skipsProfile && step.profileQuestion != null)
    }

/** The first step the server still lists that no answer on its way covers. */
internal fun nextStep(
    answers: List<QueuedAnswer>,
    steps: List<PathOnboardingStep>,
): PathOnboardingStep = steps.firstOrNull { !answers.covers(it) } ?: PathOnboardingStep.PLAN

/** The steps still ahead as the learner sees them: those whose answers are on their way are done. */
internal val SetupFlow.stepsAhead: List<PathOnboardingStep> get() = steps.filterNot { queue.answers.covers(it) }

/**
 * A gate waits while any answer before it is on its way. Answers a refusal holds go nowhere until its question is
 * answered again, so a refused gate shows itself and is answered.
 */
internal val SetupFlow.waitsForAnswers: Boolean get() = current?.isGate == true && queue.answers.isNotEmpty() && queue.refused == null

/** An answer that decides what follows is out, so its screen stays and nothing else can be answered. */
internal val SetupFlow.waitingOnAnswer: Boolean get() = queue.waitingOn != null && !queue.failed

/** Reaching a screen already in the history returns to it as it was, so Back skips the questions opened from it. */
private fun List<PathOnboardingStep>.arriving(next: PathOnboardingStep): List<PathOnboardingStep> =
    indexOf(next).let {
        if (it <
            0
        ) {
            this
        } else {
            take(it)
        }
    }

/** [step] opens from the screen shown, which its Back returns to. */
internal fun SetupFlow.opening(step: PathOnboardingStep): SetupFlow = current?.let { copy(current = step, history = history + it) } ?: this

/** The screen before this one, as the learner left it; null on the first. */
internal fun SetupFlow.goingBack(): SetupFlow? =
    history.lastOrNull()?.let {
        // A waiting answer whose save failed stops holding the screens once the learner leaves it.
        copy(current = it, history = history.dropLast(1), queue = queue.takeUnless { q -> q.failed } ?: queue.copy(waitingOn = null))
    }

/**
 * The learner answered [step]. It moves on at once unless the answer decides what follows ([waits]), whose screen
 * stays until it's saved. An answer for a screen not shown is ignored, so two presses on one screen answer it once.
 */
internal fun SetupFlow.answering(
    input: PathOnboardingAnswerInput,
    step: PathOnboardingStep,
    waits: Boolean = false,
): SetupFlow {
    val waiting = queue.waitingOn
    // A waiting answer whose save failed can be corrected on its screen; anything else waits for its reply.
    if (current != step || (waiting != null && !(queue.failed && queue.answers.any { it.id == waiting && it.step == step }))) return this
    val question = input.question
    val skipsProfile = question == SKIP_PROFILE && step.profileQuestion != null
    if (question != step.value && !skipsProfile) return this
    val answer = QueuedAnswer(queue.nextId, input, step, skipsProfile = skipsProfile)
    val kept = queue.answers.filter { it.step != step || it.id == queue.sending }
    // A refused answer's new one goes first and lets the answers held behind it go.
    val answersRefused = queue.refused?.answer?.step == step
    val queued =
        queue.copy(
            answers = if (answersRefused) listOf(answer) + kept else kept + answer,
            failed = false,
            given = if (step.profileQuestion != null) queue.given else queue.given.filter { it.step != step } + answer,
            nextId = answer.id + 1,
            refused = queue.refused.takeUnless { answersRefused },
        )
    if (waits || waiting != null) return copy(queue = queued.copy(waitingOn = answer.id))
    val next = nextStep(queued.answers, steps)
    return copy(current = next, history = (history + step).arriving(next), queue = queued)
}

/** The learner's latest answer to [step] this visit, whether it saved, is on its way or was refused. */
internal fun SetupFlow.given(step: PathOnboardingStep): PathOnboardingAnswerInput? = queue.given.find { it.step == step }?.input

internal fun SetupFlow.sending(id: Int): SetupFlow = copy(queue = queue.copy(sending = id))

/**
 * A saved answer brings the server's steps. The screen shown stays, except a waiting answer's, which moves on now, and
 * a gate's, which goes where the latest steps say once nothing is on its way. An answer that moved the goal (a language
 * goal's certificate) goes on at the other goal's first step.
 */
internal fun SetupFlow.saved(
    id: Int,
    goalId: String,
    steps: List<PathOnboardingStep>,
): SetupFlow {
    val saved = queue.answers.find { it.id == id }
    val answers = queue.answers.filter { it.id != id }
    val left = queue.copy(answers = answers, failures = 0, sending = null)
    if (goalId != this.goalId) {
        return SetupFlow(goalId, nextStep(emptyList(), steps), steps = steps, queue = AnswerQueue(nextId = left.nextId))
    }
    if (saved != null && left.waitingOn == id) {
        val next = nextStep(answers, steps)
        return copy(current = next, history = (history + saved.step).arriving(next), steps = steps, queue = left.copy(waitingOn = null))
    }
    if (current?.isGate == true && answers.isEmpty()) {
        val next = nextStep(answers, steps)
        return copy(current = next, history = history.arriving(next), steps = steps, queue = left)
    }
    return copy(steps = steps, queue = left)
}

/**
 * A read of the server's steps while the setup is open. Lesson 1 started (or finished) since leaves only the plan, so a
 * question kept from before it isn't shown again once nothing is on its way.
 */
internal fun SetupFlow.read(
    steps: List<PathOnboardingStep>,
    required: List<PathOnboardingStep>,
): SetupFlow {
    if (current == null) return this
    val next = required.firstOrNull { !queue.answers.covers(it) }
    if (current.isGate && next != null) {
        return copy(current = next, history = history.arriving(next), steps = steps)
    }
    if (current != PathOnboardingStep.PLAN && steps == listOf(PathOnboardingStep.PLAN) && queue.answers.isEmpty()) {
        return copy(current = PathOnboardingStep.PLAN, history = emptyList(), steps = steps)
    }
    return this
}

/** A save that didn't reach the server: everything stays, and nothing is sent until "Try again" or the next answer. */
internal fun SetupFlow.failed(): SetupFlow = copy(queue = queue.copy(failed = true, failures = queue.failures + 1, sending = null))

internal fun SetupFlow.retrying(): SetupFlow = copy(queue = queue.copy(failed = false))

/** A request that never answered, such as one a reclaimed process lost: it goes out again. */
internal fun SetupFlow.unsent(): SetupFlow = copy(queue = queue.copy(sending = null))

/**
 * A refused answer leaves the queue and its question comes back with what was sent and why; the answers after it wait
 * until that question is answered again.
 */
internal fun SetupFlow.refused(id: Int): SetupFlow {
    val answer = queue.answers.find { it.id == id } ?: return this
    val back = history.indexOf(answer.step)
    return copy(
        current = answer.step,
        history = if (back < 0) history else history.take(back),
        queue =
            queue.copy(
                answers = queue.answers - answer,
                refused = RefusedAnswer(answer),
                sending = null,
                waitingOn = null,
            ),
    )
}

/** Start over: answers not sent yet are dropped. */
internal fun SetupFlow.dropped(): SetupFlow = copy(queue = AnswerQueue(nextId = queue.nextId))

private const val SKIP_PROFILE = "skipProfile"

/** The answer's question, as the API names it. */
private val PathOnboardingAnswerInput.question: String?
    get() =
        (
            ApiRequestJson
                .encodeToJsonElement(
                    PathOnboardingAnswerInput.serializer(),
                    this,
                ).jsonObject["question"] as? JsonPrimitive
        )?.content

/** Kept as the JSON the API takes, so an answer on its way survives a reclaimed process. */
private object AnswerInputJson : KSerializer<PathOnboardingAnswerInput> {
    override val descriptor = PrimitiveSerialDescriptor("PathOnboardingAnswerInputJson", PrimitiveKind.STRING)

    override fun serialize(
        encoder: Encoder,
        value: PathOnboardingAnswerInput,
    ) = encoder.encodeString(ApiRequestJson.encodeToString(PathOnboardingAnswerInput.serializer(), value))

    override fun deserialize(decoder: Decoder): PathOnboardingAnswerInput =
        ApiJson.decodeFromString(PathOnboardingAnswerInput.serializer(), decoder.decodeString())
}
