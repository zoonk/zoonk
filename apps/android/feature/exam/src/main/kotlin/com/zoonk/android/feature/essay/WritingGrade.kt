package com.zoonk.android.feature.essay

import androidx.compose.runtime.Immutable
import com.zoonk.api.models.WritingGuideOutput
import com.zoonk.api.models.WritingGuideOutputStepsInner
import com.zoonk.api.models.WritingGuideStepOutput.Kind
import com.zoonk.api.models.WritingRangeOutput
import com.zoonk.api.models.WritingResultOutput
import com.zoonk.api.models.WritingResultOutputLevelsCriteriaInner
import com.zoonk.api.models.WritingResultOutputLevelsErrorsInner
import com.zoonk.api.models.WritingResultOutputLevelsNextStep
import com.zoonk.api.models.WritingResultOutputLevelsProgress
import com.zoonk.api.models.WritingResultOutputPointsRowsInner
import com.zoonk.api.models.WritingZeroKind

/**
 * A graded written answer, one shape for both of the API's kinds: [points] is there only when the
 * notice gives a scale and its rubric passed its check; without it the answer has a level per
 * criterion and no total.
 */
@Immutable
data class WritingGrade(
    val guide: WritingGuideOutput,
    val criteria: List<WritingResultOutputLevelsCriteriaInner>,
    val errors: List<WritingResultOutputLevelsErrorsInner>,
    val ignoredFrom: Int?,
    val nextStep: WritingResultOutputLevelsNextStep?,
    val progress: WritingResultOutputLevelsProgress?,
    val points: WritingPoints?,
    /** The server's count of the sent text's lines; older grades leave it out. */
    val estimatedLines: Int? = null,
    /** The notice's rule that gives the answer a zero, in its words, with levels or points. */
    val zeroReason: String? = null,
    /** Which rule zeroed it; older answers leave it out. */
    val zeroKind: WritingZeroKind? = null,
    val zeroQuote: String? = null,
) {
    val onlyItems get() = !criteria.singleOrNull()?.items.isNullOrEmpty()

    val focus =
        if (nextStep?.kind ==
            WritingResultOutputLevelsNextStep.Kind.CRITERION
        ) {
            criteria.firstOrNull { it.id == nextStep.criterionId }
        } else {
            null
        }
    val turnedBack get() = screens.last() == WritingScreen.Zero || screens.last() == WritingScreen.Short

    fun canRewrite(unsent: Boolean) = unsent || screens.any { it != WritingScreen.Score && it != WritingScreen.Everything }

    val opening =
        guide.steps
            .filterIsInstance<WritingGuideOutputStepsInner.WritingGuideScoreOutputValue>()
            .firstOrNull()
            ?.value
            ?.comment
    val screens =
        buildList {
            for (step in guide.steps) {
                when (step) {
                    is WritingGuideOutputStepsInner.WritingGuideScoreOutputValue -> {
                        add(WritingScreen.Score)
                    }

                    is WritingGuideOutputStepsInner.WritingGuideStepOutputValue -> {
                        add(
                            when (step.value.kind) {
                                Kind.FIX -> WritingScreen.Fix
                                Kind.LIMIT -> WritingScreen.Limit
                                Kind.CORRECTIONS -> WritingScreen.Corrections
                                Kind.ZERO -> WritingScreen.Zero
                                Kind.SHORT -> WritingScreen.Short
                            },
                        )
                    }

                    is WritingGuideOutputStepsInner.WritingGuideOutputStepsItemUnknownValue -> {
                        continue
                    }
                }
            }
            if (lastOrNull() != WritingScreen.Zero && lastOrNull() != WritingScreen.Short) add(WritingScreen.Everything)
        }
}

@Immutable
data class WritingPoints(
    val max: Double,
    val total: WritingRangeOutput,
    /** Positive: what language errors take away. */
    val deduction: WritingRangeOutput,
    val rows: List<WritingResultOutputPointsRowsInner>,
    /** How many decimals this scale shows. */
    val decimals: Int,
)

enum class WritingScreen { Score, Fix, Limit, Corrections, Zero, Short, Everything }

fun WritingResultOutput.toGrade(): WritingGrade? =
    when (this) {
        is WritingResultOutput.WritingResultOutputUnknownValue -> {
            null
        }

        is WritingResultOutput.WritingResultOutputLevelsValue -> {
            WritingGrade(
                value.guide,
                value.criteria,
                value.errors.sortedBy { it.start },
                value.ignoredFrom?.toInt(),
                value.nextStep,
                value.progress,
                points = null,
                estimatedLines = value.estimatedLines?.toInt(),
                zeroReason = value.zeroReason,
                zeroKind = value.zeroKind,
                zeroQuote = value.zeroQuote,
            )
        }

        is WritingResultOutput.WritingResultOutputPointsValue -> {
            WritingGrade(
                value.guide,
                value.criteria,
                value.errors.sortedBy { it.start },
                value.ignoredFrom?.toInt(),
                value.nextStep,
                value.progress,
                WritingPoints(
                    value.max,
                    value.total,
                    value.deduction,
                    value.rows,
                    value.decimals?.toInt() ?: 0,
                ),
                value.estimatedLines?.toInt(),
                value.zeroReason,
                value.zeroKind,
                value.zeroQuote,
            )
        }
    }
