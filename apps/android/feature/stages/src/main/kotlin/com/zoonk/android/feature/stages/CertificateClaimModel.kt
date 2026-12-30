package com.zoonk.android.feature.stages

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.certificates.CertificateStore
import com.zoonk.android.navigation.AppRoute
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Main's "Get your certificate" on a plan's card, for units finished without a write that awards
 * them (a plan rewrite, a lesson held back, a plan finished before certificates). The claim opens what
 * it wrote, the new ones when there are any. What a claim leads to belongs to the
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

    val opened = visit.outcome<AppRoute>()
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
                    val route =
                        if (unshown.isNotEmpty()) {
                            AppRoute.ClaimedCertificates(unshown)
                        } else {
                            result.value.singleOrNull()?.let { AppRoute.Certificate(it.code) } ?: AppRoute.Certificates
                        }
                    opened.send(started, route)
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
