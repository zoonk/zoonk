package com.zoonk.android.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import java.lang.ref.WeakReference
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.TimeSource

/** Call it on the main thread; [scope] is the app scope on `Dispatchers.Main.immediate`. */
class AppCache(
    val session: SessionSource,
    val scope: CoroutineScope,
    private val timeSource: TimeSource = TimeSource.Monotonic,
) {
    private val resources = mutableListOf<WeakReference<Resource<*>>>()
    private val keyedReads = mutableListOf<WeakReference<KeyedResources<*, *>>>()

    /**
     * A fetch returning null shows [LoadState.Empty], as a value matching [isEmpty] does. [needs] reads what its page can't go on
     * without and throws where a value is newer than this build: the page then says to update ([ApiError.UpdateNeeded]), whether
     * the value came from the fetch or from a write's answer.
     */
    fun <T : Any> resource(
        audience: Audience,
        domains: Set<CacheDomain> = emptySet(),
        maxAge: Duration = DEFAULT_MAX_AGE,
        isEmpty: (T) -> Boolean = { false },
        needs: (T) -> Unit = {},
        fetch: suspend (AuthenticatedSession?) -> T?,
    ): Resource<T> {
        val resource = Resource(audience, domains, maxAge, session, scope, timeSource, isEmpty, needs, fetch)
        resources.removeAll { it.get() == null }
        resources += WeakReference(resource)
        return resource
    }

    /**
     * Keeps every key a screen shows plus the [recentLimit] most recently used others;
     * [releaseInactive] drops the rest, which load again when opened.
     */
    fun <K, T : Any> keyed(
        audience: Audience,
        domains: Set<CacheDomain> = emptySet(),
        maxAge: Duration = DEFAULT_MAX_AGE,
        recentLimit: Int = 8,
        isEmpty: (T) -> Boolean = { false },
        needs: (T) -> Unit = {},
        fetch: suspend (AuthenticatedSession?, K) -> T?,
    ): KeyedResources<K, T> {
        val keyed =
            KeyedResources<K, T>(recentLimit) { key ->
                resource(audience, domains, maxAge, isEmpty, needs) { session -> fetch(session, key) }
            }
        keyedReads.removeAll { it.get() == null }
        keyedReads += WeakReference(keyed)
        return keyed
    }

    /** Resources on screen refetch now, the others when next shown. */
    fun invalidate(
        domains: Set<CacheDomain>,
        except: Set<Resource<*>> = emptySet(),
    ) {
        live().filter { it !in except && it.domains.any(domains::contains) }.forEach { it.invalidate() }
    }

    /** There's a connection again: what a screen shows and couldn't be read is asked for. */
    fun readFailedAgain() {
        live().filter { it.isShown && it.freshState.value == LoadState.Failed(ApiError.Network) }.forEach { scope.launch { it.refresh() } }
    }

    /** Every read is stale once the app shows another language: the API writes part of its answers (countries, questions) in it. */
    suspend fun followLanguage(shown: Flow<String>) {
        shown
            .distinctUntilChanged()
            .drop(1)
            .collect { live().forEach { it.invalidate() } }
    }

    fun followSession() {
        live().forEach { it.followSession() }
    }

    fun releaseInactive() {
        keyedReads.mapNotNull { it.get() }.forEach { it.releaseInactive() }
    }

    /**
     * Runs a learner's whole save in the app scope: its wait in a queue, its writes and what it changes here. Leaving
     * the screen that asked ends only that screen's wait for it.
     */
    suspend fun <T> save(block: suspend () -> T): T = scope.async(start = CoroutineStart.UNDISPATCHED) { block() }.await()

    /**
     * A write the learner made, which [save] finishes even once its screen is gone.
     *
     * After success it applies [replacing]'s values, then revalidates every other resource reading
     * [invalidating]. [MutationResult.Obsolete] when there's no session or it changed during the
     * write; `Unauthorized` signs that session out.
     *
     * A failure is reported as what the learner is shown ([shows]; null for a write whose failure shows nothing), unless
     * the screen explains it ([explained], such as a refusal it names).
     */
    suspend fun <T> mutate(
        invalidating: Set<CacheDomain> = emptySet(),
        replacing: (T) -> List<Replacement> = { emptyList() },
        shows: ShownFailure? = ShownFailure.ChangeNotSaved,
        explained: (MutationResult.Failed) -> Boolean = { false },
        write: suspend (AuthenticatedSession) -> T,
    ): MutationResult<T> = save { request(invalidating, replacing, shows, explained, write) }

    /**
     * A start (a call, a practice, generation) or a read a screen asks for, dropped with its caller: nothing the learner
     * entered is lost. Otherwise as [mutate].
     * copied-on-purpose: Kotlin can't hand on another function's named arguments with their defaults, and stores name them.
     */
    suspend fun <T> request(
        invalidating: Set<CacheDomain> = emptySet(),
        replacing: (T) -> List<Replacement> = { emptyList() },
        shows: ShownFailure? = ShownFailure.ChangeNotSaved,
        explained: (MutationResult.Failed) -> Boolean = { false },
        write: suspend (AuthenticatedSession) -> T,
    ): MutationResult<T> {
        val identity = session.current ?: return MutationResult.Obsolete
        return try {
            val value = write(identity)
            if (session.current != identity) return MutationResult.Obsolete
            val replacements = replacing(value)
            replacements.forEach { it.apply() }
            invalidate(invalidating, except = replacements.map { it.resource }.toSet())
            MutationResult.Done(value)
        } catch (e: CancellationException) {
            // The server may have taken it before it was dropped.
            invalidate(invalidating)
            throw e
        } catch (e: Exception) {
            val error = e.toApiError()
            if (error == ApiError.Unauthorized) session.expire(identity)
            if (error == ApiError.Unauthorized || session.current != identity) {
                MutationResult.Obsolete
            } else {
                val refusal = e as? ApiException
                MutationResult.Failed(error, refusal?.code, refusal?.status, refusal?.details).also { failed ->
                    if (shows != null && !explained(failed)) ShownFailures.report(shows, e)
                }
            }
        }
    }

    private fun live() = resources.mapNotNull { it.get() }

    companion object {
        val DEFAULT_MAX_AGE = 5.minutes
    }
}

sealed interface MutationResult<out T> {
    data class Done<T>(
        val value: T,
    ) : MutationResult<T>

    /** [code], [status] and [details] are the API's refusal, as [ApiException] carries them. */
    data class Failed(
        val error: ApiError,
        val code: String? = null,
        val status: Int? = null,
        val details: JsonElement? = null,
    ) : MutationResult<Nothing>

    /** Another session is current now (or none): change nothing on screen. */
    data object Obsolete : MutationResult<Nothing>
}

class KeyedResources<K, T : Any> internal constructor(
    private val recentLimit: Int,
    private val create: (K) -> Resource<T>,
) {
    private val entries = LinkedHashMap<K, Resource<T>>(16, 0.75f, true)

    operator fun get(key: K): Resource<T> {
        val resource = entries.getOrPut(key) { create(key) }
        // Oldest first; the key just asked for is the newest and never goes.
        val evictable = entries.filter { (k, r) -> k != key && !r.isShown }.keys.toList()
        val inactive = entries.values.count { !it.isShown }
        evictable.take((inactive - recentLimit).coerceAtLeast(0)).forEach(entries::remove)
        return resource
    }

    /** Marks stale every kept read whose key [matches], as [Resource.invalidate] does, for a change to each of them. */
    fun invalidate(
        rereadsWhileShown: Boolean = true,
        matches: (K) -> Boolean,
    ) {
        entries.filterKeys(matches).values.forEach { it.invalidate(rereadsWhileShown) }
    }

    /** Changes every kept read whose key [matches] in place, as [Resource.update] does. */
    fun update(
        matches: (K) -> Boolean,
        transform: (T) -> T,
    ) {
        entries.filterKeys(matches).values.forEach { it.update(transform) }
    }

    internal fun releaseInactive() {
        entries.values.removeAll { !it.isShown }
    }

    internal val size get() = entries.size
}
