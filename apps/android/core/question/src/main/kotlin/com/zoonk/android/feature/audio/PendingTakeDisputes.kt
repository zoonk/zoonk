package com.zoonk.android.feature.audio

import kotlinx.coroutines.CompletableDeferred
import java.util.UUID

class PendingTakeDisputes {
    private val pending = mutableMapOf<UUID, CompletableDeferred<Unit>>()

    suspend fun dispute(
        take: TakeDispute,
        takes: SpokenTakes,
        onDisputed: () -> Unit,
    ) {
        if (take.takeId in pending) return
        val settled = CompletableDeferred<Unit>()
        pending[take.takeId] = settled
        try {
            if (take.dispute(takes)) onDisputed()
        } finally {
            pending.remove(take.takeId)
            settled.complete(Unit)
        }
    }

    suspend fun await() {
        while (true) {
            val settled = pending.values.firstOrNull() ?: return
            settled.await()
        }
    }
}
