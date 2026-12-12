package com.zoonk.android.feature.onboarding.start

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.onboarding.OnboardingStore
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

    enum class Failure { Temporary, Conflict }

    var failure by mutableStateOf<Failure?>(null)
        private set

    fun restore(
        saved: StartMaterial,
        composer: MaterialComposer,
        untouched: Boolean,
    ) {
        if (basis != null || handedOff || failure == Failure.Conflict) return
        val prior = saved.sources.map { it.id }
        if (!changed && untouched && composer.chips.isEmpty()) {
            composer.restore(saved.sources)
        }
        desired = composer.sourceIds.map(UUID::fromString)
        if (prior != desired && (prior.isNotEmpty() || !changed)) {
            failure = Failure.Conflict
            return
        }
        basis = saved
        failure = null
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
                if (failure == Failure.Conflict) return@withLock
                val saved = basis ?: return@withLock
                val ids = desired
                if (saved.sources.map { it.id } == ids) {
                    failure = null
                    return@withLock
                }
                val input = StartMaterialInput(sourceIds = ids, revision = saved.revision)
                when (val outcome = store.saveStartMaterial(sessionKey, read, input)) {
                    is MutationResult.Done -> {
                        basis = outcome.value
                        failure = null
                    }

                    MutationResult.Obsolete -> {}

                    is MutationResult.Failed -> {
                        failure = if (outcome.status == 409) Failure.Conflict else Failure.Temporary
                    }
                }
            }
        }
    }
}
