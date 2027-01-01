package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.feature.onboarding.start.text
import com.zoonk.api.models.BuddyInput
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingAnswerInputLevel
import com.zoonk.api.models.PathOnboardingAnswerInputReason
import kotlinx.datetime.LocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/*
 * A question Back reopens opens on the learner's latest answer this visit ([SetupFlow.given]), else the one saved on
 * the goal, so it also does after the app reopens (main's `onboarding-step-screen.tsx` and `onboarding-view-reads.ts`).
 */

private typealias Details = Map<String, JsonElement>

/** The reason picked, then the words typed in its place for a certificate or Something else. */
internal fun openingReason(
    given: PathOnboardingAnswerInput?,
    details: Details,
): List<String> {
    val reason = (given as? PathOnboardingAnswerInput.PathOnboardingAnswerInputReasonValue)?.value
    if (reason != null) return reason.reason?.let { listOf(it.value, reason.words.orEmpty()) }.orEmpty()
    val choice = details.text("reasonChoice")?.takeIf { saved -> PathOnboardingAnswerInputReason.Reason.entries.any { it.value == saved } }
    val saved = details.text("reason")
    return choice?.let { listOf(it, saved.takeIf { words -> words != it }.orEmpty()) }.orEmpty()
}

private val TARGET_FIELDS = mapOf("admission" to "targetNote", "position" to "targetPosition", "score" to "targetScore")

internal fun openingTarget(
    given: PathOnboardingAnswerInput?,
    details: Details,
): List<String> {
    val target = (given as? PathOnboardingAnswerInput.PathOnboardingAnswerInputTargetValue)?.value
    if (target != null) return listOf(target.target.orEmpty())
    val field = TARGET_FIELDS[details.text("examTarget")] ?: TARGET_FIELDS.getValue("admission")
    return listOf(details.text(field).orEmpty())
}

/** The row picked and the words typed for a job the list doesn't have, as [JobStep] keeps them. */
internal fun openingJob(
    given: PathOnboardingAnswerInput?,
    details: Details,
    jobs: List<String>,
): List<String> {
    val job = openingTarget(given, details).single()
    return if (job.isEmpty() || job in jobs) listOf(job, "") else listOf(ANOTHER_JOB, job)
}

internal fun openingDate(
    given: PathOnboardingAnswerInput?,
    goal: PathGoal,
): LocalDate? {
    val date = (given as? PathOnboardingAnswerInput.PathOnboardingAnswerInputTargetDateValue)?.value ?: return goal.examDate
    return date.targetDate
}

internal fun openingLevel(
    given: PathOnboardingAnswerInput?,
    goal: PathGoal,
): LevelChoice? {
    val level = (given as? PathOnboardingAnswerInput.PathOnboardingAnswerInputLevelValue)?.value ?: return goal.levelChoice()
    return if (level.requestPlacement == true) LevelChoice.QuickTest else level.level?.let(LevelChoice::Own)
}

internal fun openingKnownSubjects(
    given: PathOnboardingAnswerInput?,
    details: Details,
): List<String> {
    val level = (given as? PathOnboardingAnswerInput.PathOnboardingAnswerInputLevelValue)?.value
    if (level != null) return level.knownSubjects.orEmpty()
    return (details["knownSubjects"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
}

/** The buddy picked this visit, else the learner's own once setup has saved it. */
internal fun openingBuddy(
    given: PathOnboardingAnswerInput?,
    own: BuddyInput?,
): BuddyInput? = (given as? PathOnboardingAnswerInput.PathOnboardingAnswerInputBuddyValue)?.value?.buddy ?: own

private fun PathGoal.levelChoice(): LevelChoice? {
    val level = details.text("level")?.let { saved -> PathOnboardingAnswerInputLevel.Level.entries.find { it.value == saved } }
    if (level != null) return LevelChoice.Own(level)
    val answered = (details["answered"] as? JsonArray)?.any { (it as? JsonPrimitive)?.contentOrNull == "level" } == true
    return LevelChoice.QuickTest.takeIf { answered }
}
