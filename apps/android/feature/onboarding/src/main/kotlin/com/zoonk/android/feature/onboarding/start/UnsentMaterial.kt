package com.zoonk.android.feature.onboarding.start

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.api.models.StartMaterial
import com.zoonk.api.models.StartMaterialInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.UUID

/** One signed-in opening of Start. Each change uses the previous save's revision, even when the last chip leaves mid-save. */
internal class UnsentMaterial(
    private val sessionKey: String,
    private val store: OnboardingStore,
    private val scope: CoroutineScope,
) {
    val read = store.startMaterial(sessionKey)
    private val writes = Mutex()
    private var basis: StartMaterial? = null
    private var changed = false
    private var handedOff = false
    private var desired = emptyList<UUID>()

    var failed by mutableStateOf(false)
        private set

    fun restore(
        saved: StartMaterial,
        composer: MaterialComposer,
        untouched: Boolean,
    ) {
        if (basis != null || handedOff) return
        val prior = saved.sources.map { it.id }
        if (!changed && untouched && composer.chips.isEmpty()) {
            composer.restore(saved.sources)
        }
        desired = composer.sourceIds.map(UUID::fromString)
        if (prior != desired && (prior.isNotEmpty() || !changed)) {
            failed = true
            return
        }
        basis = saved
        failed = false
        if (prior != desired) save()
    }

    fun change(material: List<KeptChip>) {
        changed = true
        handedOff = false
        val ids = material.mapNotNull { it.source?.id?.let(UUID::fromString) }
        if (ids == desired) return
        desired = ids
        if (basis != null) save()
    }

    fun complete() {
        handedOff = true
        desired = emptyList()
        if (basis != null) save()
    }

    fun retry() {
        if (basis != null) {
            save()
        } else {
            scope.launch { read.refresh() }
        }
    }

    private fun save() {
        scope.launch {
            writes.withLock {
                val saved = basis ?: return@withLock
                val ids = desired
                if (saved.sources.map { it.id } == ids) {
                    failed = false
                    return@withLock
                }
                val input = StartMaterialInput(sourceIds = ids, revision = saved.revision)
                when (val outcome = store.saveStartMaterial(sessionKey, read, input)) {
                    is WriteOutcome.Done -> {
                        basis = outcome.value
                        failed = false
                    }

                    WriteOutcome.Obsolete -> {}

                    else -> {
                        failed = true
                    }
                }
            }
        }
    }
}
