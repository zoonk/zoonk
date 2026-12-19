package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.StepState
import com.zoonk.android.data.isStopped

/** The run's plan exists, so what waits on it asks now instead of at its next check. */
internal val GenerationRun.planMade get() = steps["createPlan"] == StepState.Completed

/** Polling that failed reads as a lost connection, whose Try again polls again. */
internal fun GenerationRun.withPoll(failed: Boolean): GenerationRun =
    if (failed) copy(status = GenerationRun.Status.Failed, failure = GenerationFailure.Connection) else this

/** What stops a wait its reads follow: the reads, or the run itself; the run's own lost connection doesn't. */
internal fun GenerationRun.stoppedBy(pollFailed: Boolean): GenerationFailure? =
    if (pollFailed) GenerationFailure.Connection else failure.takeIf { isStopped }
