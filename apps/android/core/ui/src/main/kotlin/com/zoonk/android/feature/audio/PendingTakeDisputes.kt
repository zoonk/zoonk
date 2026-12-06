package com.zoonk.android.feature.audio

import kotlinx.coroutines.CompletableDeferred
import java.util.UUID

class PendingTakeDisputes {
    private data class Claim(
        val reviewId: UUID?,
        val settled: CompletableDeferred<Unit>,
    )

    private val pending = mutableMapOf<UUID, Claim>()

    suspend fun dispute(
        take: TakeDispute,
        takes: SpokenTakes,
        reviewId: UUID? = null,
        onDisputed: () -> Unit,
    ) {
        if (take.takeId in pending) return
        val settled = CompletableDeferred<Unit>()
        pending[take.takeId] = Claim(reviewId, settled)
        try {
            if (take.dispute(takes)) onDisputed()
        } finally {
            pending.remove(take.takeId)
            settled.complete(Unit)
        }
    }

    suspend fun await(reviewId: UUID? = null) {
        while (true) {
            val claim = pending.values.firstOrNull { reviewId == null || it.reviewId == reviewId } ?: return
            claim.settled.await()
        }
    }
}
