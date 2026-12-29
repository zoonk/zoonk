package com.zoonk.android.feature.stages

import com.zoonk.api.models.PathCloser
import com.zoonk.api.models.PathStageEnd
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanSkippedRow

/**
 * The plan as this build can show it: without a notice, what ends a stage or closes a block, or a skipped row, of a kind or in a state it
 * doesn't know, which it would otherwise call a practice still to do.
 */
internal fun Plan.known(): Plan =
    copy(
        notice = notice?.takeIf { it != Plan.Notice.UNKNOWN_DEFAULT_OPEN_API },
        skipped = skipped.copy(rows = skipped.rows.filter { it.kind != PlanSkippedRow.Kind.UNKNOWN_DEFAULT_OPEN_API }),
        stages =
            stages.map { stage ->
                stage.copy(
                    end = stage.end?.known(),
                    chapters = stage.chapters.map { chapter -> chapter.copy(closers = chapter.closers.filter(PathCloser::isKnown)) },
                )
            },
    )

private fun PathStageEnd.known() =
    takeIf { kind != PathStageEnd.Kind.UNKNOWN_DEFAULT_OPEN_API && state != PathStageEnd.State.UNKNOWN_DEFAULT_OPEN_API }

private val PathCloser.isKnown
    get() = kind != PathCloser.Kind.UNKNOWN_DEFAULT_OPEN_API && state != PathCloser.State.UNKNOWN_DEFAULT_OPEN_API
