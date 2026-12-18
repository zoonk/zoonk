package com.zoonk.android.feature.plan

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.country.choices
import com.zoonk.api.models.GoalAudience
import com.zoonk.api.models.GoalContentCountry
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.Plan
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.RegionChoice
import com.zoonk.api.models.ScriptChoice

@Immutable
internal data class PlanEditorState(
    val plan: Plan,
    val kind: LearnerSummaryGoal.Kind,
    val isPaused: Boolean,
    val language: String,
    val variety: Variety?,
    val contentCountry: GoalContentCountry?,
    val examplesCountry: String?,
    val suggestedCountries: List<CountryChoice>,
    val targetLanguage: String?,
    val scriptChoices: List<ScriptChoice>,
    val readingScript: ReadingScript?,
    val audience: GoalAudience?,
    /** The goal's new lessons on their way, which a switching audience's pick shows. */
    val rebuild: PlanRebuild?,
    val inactiveGoalName: String? = null,
) {
    val isExam get() = kind == LearnerSummaryGoal.Kind.EXAM
    val subjectsTakenOut get() = plan.areas.any { it.skipped }
    val editableCountry get() = contentCountry?.takeIf { it.editable && it.kind == GoalContentCountry.Kind.CONTENT }
}

internal fun PlanPageState.editorState() = goal.editorState(plan)

internal fun LearnerSummaryGoal.editorState(plan: Plan) =
    PlanEditorState(
        plan,
        kind,
        status == LearnerSummaryGoal.Status.PAUSED,
        language,
        variety(targetLanguage, targetRegion, regionChoices),
        contentCountry,
        examplesCountry?.name,
        suggested.choices(),
        targetLanguage,
        scriptChoices,
        readingScript,
        audience,
        rebuild.shown,
        inactiveGoalName = displayName.takeUnless { isActive },
    )

internal fun PathGoal.editorState(plan: Plan) =
    PlanEditorState(
        plan,
        LearnerSummaryGoal.Kind.entries.firstOrNull { it.value == kind.value } ?: LearnerSummaryGoal.Kind.UNKNOWN_DEFAULT_OPEN_API,
        status == PathGoal.Status.PAUSED,
        language,
        variety(targetLanguage, targetRegion, regionChoices),
        contentCountry,
        examplesCountry?.name,
        suggested.choices(),
        targetLanguage,
        scriptChoices,
        readingScript,
        audience,
        rebuild.shown,
    )

private fun variety(
    language: String?,
    region: String?,
    choices: List<RegionChoice>,
) = language?.takeIf { choices.isNotEmpty() }?.let { Variety(it, region, choices) }
