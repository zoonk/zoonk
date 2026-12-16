package com.zoonk.android.data

import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * The changes a learner makes to one resource faster than they save, as Apple's `QueuedSaves`: each shows at once and is
 * sent in the order made. The resource shows what the server has with the changes still waiting on top, so a refused one
 * takes back only itself, even when the resource can't be read again. [reread] when an answer carries only the change.
 */
internal class QueuedSaves<T : Any>(
    private val cache: AppCache,
    domain: DataDomain,
    private val reread: Boolean = false,
    fetch: suspend (AuthenticatedSession) -> T,
) {
    private class Batch<T : Any>(
        val session: AuthenticatedSession,
        var saved: T?,
    ) {
        val writes = Mutex()

        /** In the order made, which the fair [writes] sends them in. */
        val pending = ArrayDeque<(T) -> T>()

        fun shown(): T? = saved?.let { pending.fold(it) { value, edit -> edit(value) } }
    }

    private var active: Batch<T>? = null

    val resource: Resource<T> =
        cache.resource(Audience.SignedIn, setOf(domain)) { session ->
            if (session == null) return@resource null
            val saved = fetch(session)
            currentCoroutineContext().ensureActive()
            val batch = active?.takeIf { it.session == session && cache.session.current == session }
            batch?.saved = saved
            batch?.shown() ?: saved
        }

    suspend fun <R> save(
        optimistic: (T) -> T,
        confirmed: (T?, R) -> T? = { saved, _ -> saved?.let(optimistic) },
        write: suspend (AuthenticatedSession) -> R,
    ): MutationResult<R> =
        cache.save {
            val session = cache.session.current ?: return@save MutationResult.Obsolete
            resource.followSession()
            val batch = active?.takeIf { it.session == session } ?: Batch(session, resource.state.value.value).also { active = it }
            batch.pending.addLast(optimistic)
            resource.update(optimistic)

            batch.writes.withLock {
                var result: MutationResult<R> = MutationResult.Obsolete
                try {
                    if (active === batch && cache.session.current == session) result = cache.mutate(write = write)
                    result
                } finally {
                    settle(batch, result, confirmed)
                }
            }
        }

    private fun <R> settle(
        batch: Batch<T>,
        result: MutationResult<R>,
        confirmed: (T?, R) -> T?,
    ) {
        if (active !== batch) return
        batch.pending.removeFirst()
        if (batch.pending.isEmpty()) active = null
        if (cache.session.current != batch.session) return

        if (result is MutationResult.Done) batch.saved = confirmed(batch.saved, result.value)
        batch.shown()?.let(resource::replace)
        if (result is MutationResult.Done) cache.invalidate(resource.domains, except = setOf(resource))
        if (batch.pending.isEmpty() && (reread || result !is MutationResult.Done || batch.saved == null)) resource.invalidate()
    }
}
