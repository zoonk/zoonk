package com.zoonk.android.feature.onboarding.start

import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.PathGoalCreateInput
import com.zoonk.api.models.PathGoalCreateInputOutput
import com.zoonk.api.models.PathGoalDraft
import com.zoonk.api.models.PathGoalDraftOutput
import com.zoonk.api.models.PathGoalUnderstandingGoals
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathUnderstoodGoal
import kotlinx.serialization.json.JsonPrimitive
import java.util.TimeZone
import java.util.UUID

/** The card's goals past the [activeGoalsLeft] the learner's plan can still follow are Plus's: shown locked, never sent. */
internal fun PathGoalUnderstandingGoals.startableGoals(activeGoalsLeft: Long?): List<PathUnderstoodGoal> =
    goals.take(activeGoalsLeft?.toInt() ?: goals.size)

internal fun understoodGoalsInput(
    understanding: PathGoalUnderstandingGoals,
    activeGoalsLeft: Long?,
    timeZone: String,
): PathGoalCreateInput =
    PathGoalCreateInput(
        goals = understanding.startableGoals(activeGoalsLeft).map { it.draft.toGoalDraft() },
        timeZone = timeZone,
    )

internal fun explanationInput(
    draft: PathOnboardingDraft,
    question: String,
    language: String,
) = PathGoalCreateInput(
    goals =
        listOf(
            PathGoalDraft(
                kind = PathGoalDraft.Kind.EXPLAIN,
                language = language,
                prompt = draft.prompt,
                title = question,
                details = mapOf("onboardingId" to JsonPrimitive(draft.id.toString()), "question" to JsonPrimitive(draft.prompt)),
            ),
        ),
    timeZone = TimeZone.getDefault().id,
)

/** The goal to play [instrument], picked where the learner asked for one we don't teach. */
internal fun instrumentInput(
    draft: PathOnboardingDraft,
    instrument: InstrumentChoice,
    language: String,
) = PathGoalCreateInput(
    goals =
        listOf(
            PathGoalDraft(
                kind = PathGoalDraft.Kind.LEARN,
                language = language,
                prompt = draft.prompt,
                title = instrument.name,
                instrument = instrument.id,
                details =
                    mapOf(
                        "onboardingId" to JsonPrimitive(draft.id.toString()),
                        "subject" to JsonPrimitive(instrument.name),
                    ),
            ),
        ),
    timeZone = TimeZone.getDefault().id,
)

internal fun musicianshipInput(
    draft: PathOnboardingDraft,
    instrument: String,
    title: String,
    subject: String,
    language: String,
) = PathGoalCreateInput(
    goals =
        listOf(
            PathGoalDraft(
                kind = PathGoalDraft.Kind.LEARN,
                language = language,
                prompt = draft.prompt,
                title = title,
                details =
                    mapOf(
                        "instrument" to JsonPrimitive(instrument),
                        "onboardingId" to JsonPrimitive(draft.id.toString()),
                        "subject" to JsonPrimitive(subject),
                    ),
            ),
        ),
    timeZone = TimeZone.getDefault().id,
)

/** A goal its card left waiting starts as the card read it; [pauseGoalId] is the goal paused to make room for it. */
fun PathGoalCreateInputOutput.toGoalCreateInput(pauseGoalId: UUID? = null) =
    PathGoalCreateInput(
        goals = goals.map { it.toGoalDraft() },
        pauseGoalId = pauseGoalId,
        sourceIds = sourceIds,
        timeZone = TimeZone.getDefault().id,
    )

private fun PathGoalDraftOutput.toGoalDraft() =
    PathGoalDraft(
        kind = PathGoalDraft.Kind.valueOf(kind.name),
        language = language,
        prompt = prompt,
        title = title,
        displayName = displayName,
        instrument = instrument,
        details = details,
        examBlueprintId = examBlueprintId,
        primaryCourseId = primaryCourseId,
        targetDate = targetDate,
        targetLanguage = targetLanguage,
    )
