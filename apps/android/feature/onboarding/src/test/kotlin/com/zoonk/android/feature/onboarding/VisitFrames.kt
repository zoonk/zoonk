@file:OptIn(ExperimentalCoroutinesApi::class)

package com.zoonk.android.feature.onboarding

import com.zoonk.android.data.Visit
import com.zoonk.android.data.VisitOutcome
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent

/** What the screen's next frame does (`ActOn`): acts on what's owed, then says so, as often as it's owed. */
internal fun <T : Any> VisitOutcome<T>.actTwice(): List<T> {
    val acted = mutableListOf<T>()
    repeat(2) {
        value?.let {
            acted += it
            acted(it)
        }
    }
    return acted
}

/** Starts [request], ends the visit while it's out, then lets it land through [gate]. */
internal fun TestScope.leaveWhile(
    visit: Visit,
    gate: CompletableDeferred<Unit>,
    request: () -> Unit,
) {
    request()
    runCurrent()
    visit.end()
    gate.complete(Unit)
    runCurrent()
}

/** Starts [request] and lets it land through [gate] while no frame acts, as during a recreation. */
internal fun TestScope.recreateWhile(
    gate: CompletableDeferred<Unit>,
    request: () -> Unit,
) {
    request()
    gate.complete(Unit)
    runCurrent()
}
