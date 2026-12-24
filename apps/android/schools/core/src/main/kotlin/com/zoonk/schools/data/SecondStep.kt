package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * A grown-up proves it's them with a code we email, asked only when something they do needs it, and that goes on by itself with
 * nothing typed twice. The app shows its sheet while [isAsked].
 */
class SecondStep {
    private val asked = MutableStateFlow(false)
    val isAsked: StateFlow<Boolean> = asked.asStateFlow()

    private val asking = Mutex()
    private var answer: CompletableDeferred<Boolean>? = null

    /**
     * Runs [request], and again once they passed when it needed this. Someone who closes the sheet changed their mind: the refusal
     * goes on to whoever asked, who says nothing about it ([needsSecondStep]).
     */
    suspend fun <T> around(request: suspend () -> T): T =
        try {
            request()
        } catch (e: ApiException) {
            if (!e.needsSecondStep || !ask()) throw e
            request()
        }

    /** The right code was typed, or the sheet was closed without one. */
    fun settle(passed: Boolean) {
        answer?.complete(passed)
    }

    private suspend fun ask(): Boolean =
        asking.withLock {
            val waited = CompletableDeferred<Boolean>().also { answer = it }
            asked.value = true
            try {
                waited.await()
            } finally {
                asked.value = false
            }
        }
}
