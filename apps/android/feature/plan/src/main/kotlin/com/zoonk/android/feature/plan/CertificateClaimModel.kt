package com.zoonk.android.feature.plan

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.certificates.CertificateStore
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Main's "Get your certificate" on a plan's card, for units finished without a write that awards
 * them (a plan rewrite, a lesson held back, a plan finished before certificates). The claim opens what
 * it wrote: [opened] holds the codes for the screen to open, the new ones when there are any. They count as
 * seen from here, so the next task's story doesn't award them again. What a claim leads to belongs to the
 * visit that asked: a layout change while it's out still opens it, and leaving the Plan first opens nothing,
 * though its certificates are claimed all the same.
 */
class CertificateClaimModel(
    private val store: CertificateStore,
    private val goalId: UUID,
) : ViewModel() {
    var claiming by mutableStateOf(false)
        private set

    val visit = Visit()

    /** The codes of certificates a claim found already shown, to open. */
    val opened = visit.outcome<List<String>>()
    private val failure = visit.outcome<Unit>()

    val failed get() = failure.value != null

    fun claim() {
        if (claiming) return
        claiming = true
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (val result = store.claim(goalId)) {
                is MutationResult.Done -> {
                    val unshown = result.value.filter { it.shownAt == null }.map { it.code }
                    unshown.map { code -> async { store.markShown(code) } }.awaitAll()
                    opened.send(started, unshown.ifEmpty { result.value.map { it.code } })
                }

                is MutationResult.Failed -> {
                    failure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            claiming = false
        }
    }
}
