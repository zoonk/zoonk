package com.zoonk.android.feature.mindmaps

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.PrivateImages
import com.zoonk.android.data.Resource
import com.zoonk.android.data.Saves
import com.zoonk.android.data.Visit
import com.zoonk.android.data.hasContent
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.android.data.withBearer
import com.zoonk.android.feature.goalcontent.ChapterKey
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.api.models.ChapterLessonMaps
import com.zoonk.api.models.ChapterMindMap
import com.zoonk.api.models.ChapterMindMapStatus
import com.zoonk.api.models.GoalMindMap
import com.zoonk.api.models.GoalMindMapGenerations
import com.zoonk.api.models.GoalMindMaps
import com.zoonk.api.models.MindMapAllowanceStop
import com.zoonk.api.models.MindMapGeneration
import com.zoonk.api.models.SaveMindMap
import com.zoonk.api.models.SavedMindMapKind
import com.zoonk.api.models.SavedMindMapState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Request
import java.io.IOException
import java.time.Clock
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Instant

interface MindMapApi {
    suspend fun list(
        session: AuthenticatedSession,
        goalId: UUID,
    ): GoalMindMaps

    suspend fun chapter(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): ChapterMindMap

    suspend fun create(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): MindMapGeneration

    suspend fun status(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): ChapterMindMapStatus.Status

    /** The picture's file as stored; only the API's own files get the session's bearer, and a visitor reads public ones. */
    suspend fun picture(
        session: AuthenticatedSession?,
        url: String,
    ): ByteArray

    suspend fun lessonMaps(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): ChapterLessonMaps

    suspend fun save(
        session: AuthenticatedSession,
        goalId: UUID,
        target: MindMapTarget,
        saved: Boolean,
    ): SavedMindMapState

    suspend fun createAll(
        session: AuthenticatedSession,
        goalId: UUID,
    ): GoalMindMapGenerations
}

class LiveMindMapApi(
    private val api: ApiClients,
    private val images: PrivateImages,
) : MindMapApi {
    override suspend fun list(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = perform { api.clients(session).learner.listGoalMindMaps(goalId) }

    override suspend fun chapter(
        session: AuthenticatedSession,
        key: ChapterKey,
    ) = perform { api.clients(session).learner.getChapterMindMap(key.goalId, key.chapterId) }

    override suspend fun create(
        session: AuthenticatedSession,
        key: ChapterKey,
    ) = perform { api.clients(session).learner.createChapterMindMapGeneration(key.goalId, key.chapterId) }

    override suspend fun status(
        session: AuthenticatedSession,
        key: ChapterKey,
    ) = perform { api.clients(session).learner.getChapterMindMapStatus(key.goalId, key.chapterId) }.status

    override suspend fun lessonMaps(
        session: AuthenticatedSession,
        key: ChapterKey,
    ) = perform { api.clients(session).learner.listChapterLessonMaps(key.goalId, key.chapterId) }

    override suspend fun save(
        session: AuthenticatedSession,
        goalId: UUID,
        target: MindMapTarget,
        saved: Boolean,
    ) = perform { api.clients(session).learner.saveMindMap(goalId, SaveMindMap(target.kind, saved, target.id)) }

    override suspend fun createAll(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = perform { api.clients(session).learner.createGoalMindMapGenerations(goalId) }

    override suspend fun picture(
        session: AuthenticatedSession?,
        url: String,
    ): ByteArray {
        val parsed = url.toHttpUrlOrNull() ?: throw ApiException(ApiError.NotFound)
        val client = if (session != null && images.isPrivate(parsed)) api.http.withBearer(session.bearerToken) else api.http
        return withContext(Dispatchers.IO) {
            try {
                client.newCall(Request.Builder().url(parsed).build()).execute().use { response ->
                    if (!response.isSuccessful) throw ApiException(ApiError.Unavailable, status = response.code)
                    response.body.bytes()
                }
            } catch (e: IOException) {
                throw ApiException(ApiError.Network)
            }
        }
    }
}

/** A map a learner can save: a chapter's, or one of its lessons'. */
data class MindMapTarget(
    val kind: SavedMindMapKind,
    val id: UUID,
)

sealed interface MindMapCreated {
    /** Started, joined, already drawn, locked for Plus or without a map: the reads, read again, say which. */
    data object Read : MindMapCreated

    /** [subject]: what ran out, the maps, the lessons the map would write first, or the day's AI help. */
    data class Refused(
        val limit: Limit,
        val subject: LimitSubject,
    ) : MindMapCreated

    /** The request, or the reads after it, didn't come through. */
    data object Unreachable : MindMapCreated
}

/** A goal's mind maps, and making one: a model call, so only from a learner's tap. */
class MindMapStore(
    private val api: MindMapApi,
    private val cache: AppCache,
    /** When a refusal arrives, as [Limit.Reached.received] reads it. */
    private val clock: Clock = Clock.systemUTC(),
) {
    private val readsStarted = AtomicLong()
    private val watchers = CopyOnWriteArrayList<ReadWatcher>()

    val list: KeyedResources<UUID, GoalMindMaps> =
        cache.keyed(Audience.SignedIn, DOMAINS) { session, goalId ->
            session?.let {
                read(goalId, wholeList = true, { maps -> maps.chapters.map { it.chapterId } }) {
                    // A saved map of a kind this build can't open.
                    api.list(it, goalId).run { copy(saved = saved.filter { map -> map.kind != SavedMindMapKind.UNKNOWN_DEFAULT_OPEN_API }) }
                }.also { listed(goalId, it) }
            }
        }

    val chapter: KeyedResources<ChapterKey, ChapterMindMap> =
        cache.keyed(Audience.SignedIn, DOMAINS) { session, key ->
            session?.let { read(key.goalId, wholeList = false, { listOf(key.chapterId) }) { api.chapter(it, key) } }
        }

    /** A chapter's lesson maps, read when a deck or a row reaches them. */
    val lessonMaps: KeyedResources<ChapterKey, ChapterLessonMaps> =
        cache.keyed(Audience.SignedIn, DOMAINS) { session, key -> session?.let { api.lessonMaps(it, key) } }

    /**
     * Saves [target] or removes it, as [saved] says. Every read of it kept shows the answer at once;
     * the goal's Saved list, whose order the server decides, reads again.
     */
    suspend fun save(
        goalId: UUID,
        target: MindMapTarget,
        saved: Boolean,
    ): MutationResult<SavedMindMapState> =
        cache.save {
            val result = cache.mutate(invalidating = SAVED) { api.save(it, goalId, target, saved) }
            if (result is MutationResult.Done) showSaved(goalId, target, result.value.saved)
            result
        }

    private val queue = Saves<MindMapTarget>(cache)

    /** A screen's [visit] to the map saves, saving them from [goalId]. */
    fun saves(
        visit: Visit,
        goalId: UUID,
    ) = queue.on(visit) { target, saved ->
        when (val result = save(goalId, target, saved)) {
            is MutationResult.Done -> MutationResult.Done(result.value.saved)
            is MutationResult.Failed -> result
            MutationResult.Obsolete -> MutationResult.Obsolete
        }
    }

    private fun showSaved(
        goalId: UUID,
        target: MindMapTarget,
        saved: Boolean,
    ) {
        when (target.kind) {
            SavedMindMapKind.UNKNOWN_DEFAULT_OPEN_API -> {
                return
            }

            SavedMindMapKind.CHAPTER -> {
                list[goalId].update { maps ->
                    maps.copy(chapters = maps.chapters.map { if (it.chapterId == target.id) it.copy(saved = saved) else it })
                }
                chapter[ChapterKey(goalId, target.id)].update { it.copy(saved = saved) }
            }

            SavedMindMapKind.LESSON -> {
                lessonMaps.update({ it.goalId == goalId }) { maps ->
                    maps.copy(lessons = maps.lessons.map { if (it.lessonId == target.id) it.copy(saved = saved) else it })
                }
            }
        }
    }

    /**
     * Starts every chapter map the goal's offer counts: a model call, so only from a learner's tap.
     * The list, read again, says what came of it, and so does each of the goal's chapters read
     * earlier, once it shows again; null when the session changed meanwhile.
     */
    suspend fun createAll(goalId: UUID): Boolean? =
        when (val result = cache.request(invalidating = setOf(DataDomain.Allowance)) { api.createAll(it, goalId) }) {
            is MutationResult.Done -> {
                result.value.stop
                    ?.takeIf { result.value.accepted.isEmpty() }
                    ?.let { stopOffer(goalId, it) }
                chapter.invalidate { it.goalId == goalId }
                list[goalId].reread()
            }

            is MutationResult.Failed -> {
                Limit.of(result, clock.instant())?.let(result::pageStop)?.let {
                    stopOffer(goalId, it)
                    list[goalId].reread()
                } ?: false
            }

            MutationResult.Obsolete -> {
                null
            }
        }

    /**
     * A refusal that stops every map is the newest answer about the offer: it's written over the list as one, so
     * a read already on its way can't land on it, and the read after it replaces it.
     */
    private fun stopOffer(
        goalId: UUID,
        stop: MindMapAllowanceStop,
    ) {
        val listed = list[goalId]
        val maps = listed.state.value.value ?: return
        listed.replace(maps.copy(createOffer = maps.createOffer.copy(startable = 0, stop = stop)))
    }

    /**
     * Lessons a list read shows for a chapter that the list didn't before (a map's run wrote them)
     * mark that chapter's lesson maps stale, a read still on its way included, since the study deck
     * takes its lessons from the list. Only a change does, so reading the list again doesn't restart
     * a read on its way.
     */
    private fun listed(
        goalId: UUID,
        maps: GoalMindMaps,
    ) {
        val before =
            list[goalId]
                .state.value.value
                ?.lessonGroups
                .orEmpty()
                .associate { it.chapterId to it.lessonIds }
        val grown = maps.lessonGroups.filterNot { before[it.chapterId].orEmpty().containsAll(it.lessonIds) }.map { it.chapterId }
        lessonMaps.invalidate { it.goalId == goalId && it.chapterId in grown }
    }

    /** The number of the last read started: what a screen notes now gives way to any read started later. */
    fun readMark(): Long = readsStarted.get()

    /**
     * Tells [arrived] of each read of [goalId]'s maps that comes through: the chapters it read, the
     * number it started with, and whether it read the goal's whole list or one chapter. Returns what
     * stops it.
     */
    fun watchReads(
        goalId: UUID,
        arrived: (chapterIds: List<UUID>, started: Long, wholeList: Boolean) -> Unit,
    ): () -> Unit {
        val watcher = ReadWatcher(goalId, arrived)
        watchers += watcher
        return { watchers -= watcher }
    }

    private suspend fun <T> read(
        goalId: UUID,
        wholeList: Boolean,
        chapters: (T) -> List<UUID>,
        fetch: suspend () -> T,
    ): T {
        val started = readsStarted.incrementAndGet()
        return fetch().also { value -> watchers.filter { it.goalId == goalId }.forEach { it.arrived(chapters(value), started, wholeList) } }
    }

    /** Null when the session changed meanwhile. The reads say what came of it; a refusal that stops every map is written into the offer. */
    suspend fun create(key: ChapterKey): MindMapCreated? =
        when (
            val result =
                cache.request(
                    invalidating = setOf(DataDomain.Allowance),
                    explained = { it.status == UNPROCESSABLE },
                ) { api.create(it, key) }
        ) {
            is MutationResult.Done -> readAgain(key)
            is MutationResult.Failed -> refused(result, key)
            MutationResult.Obsolete -> null
        }

    private suspend fun refused(
        result: MutationResult.Failed,
        key: ChapterKey,
    ): MindMapCreated {
        if (result.status == UNPROCESSABLE) return readAgain(key)
        val limit = Limit.of(result, clock.instant()) ?: return MindMapCreated.Unreachable
        // What stops every map is the list's offer's to say; the row keeps its tap's answer, which other screens show alone.
        result.pageStop(limit)?.let {
            stopOffer(key.goalId, it)
            readAgain(key)
        }
        return MindMapCreated.Refused(limit, result.details.ranOut().limitSubject)
    }

    private suspend fun readAgain(key: ChapterKey) = if (refresh(key)) MindMapCreated.Read else MindMapCreated.Unreachable

    /** Null when it couldn't be read; the poll counts those. */
    suspend fun status(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): ChapterMindMapStatus.Status? =
        try {
            api.status(session, key)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            null
        }

    /**
     * Whether the reads kept of the map show [status], reading them again first when they don't;
     * false when they still don't or a read didn't come through, which the poll counts as a miss.
     */
    suspend fun agrees(
        key: ChapterKey,
        status: MindMapShown,
    ): Boolean = shows(key, status) || (refresh(key) && shows(key, status))

    private fun shows(
        key: ChapterKey,
        status: MindMapShown,
    ): Boolean {
        val listed =
            list[key.goalId]
                .state.value.value
                ?.chapters
                ?.firstOrNull { it.chapterId == key.chapterId }
        val read = chapter[key].state.value.value
        return listOfNotNull(listed?.status?.shown, read?.status?.shown).all { it == status }
    }

    /** Reads the map again wherever a read of it is kept (the others load fresh when shown); false when one didn't come through. */
    private suspend fun refresh(key: ChapterKey): Boolean = listOf(list[key.goalId], chapter[key]).map { it.reread() }.all { it }

    /** A read already on its way may predate what this one is for (a map started, a status read), so it's dropped rather than joined. */
    private suspend fun Resource<*>.reread(): Boolean {
        invalidate()
        if (!state.value.hasContent) return true
        val before = revision
        refresh()
        return revision != before
    }

    /** The app's, so a picture the learner picked a file for is written once its screen is gone too. */
    val pictureScope get() = cache.scope

    suspend fun picture(
        session: AuthenticatedSession?,
        url: String,
    ): ByteArray? =
        try {
            api.picture(session, url)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            null
        }

    private companion object {
        // Subscribing lifts the free lesson limit that writing a map's lessons counts against.
        val DOMAINS = setOf(DataDomain.Goals, DataDomain.UserProgress, DataDomain.UserSubscription, DataDomain.SavedMindMaps)
        const val UNPROCESSABLE = 422

        /** The learner's first saved map earns the Hexagon glasses, which the collection and the buddy count read as progress. */
        val SAVED = setOf(DataDomain.SavedMindMaps, DataDomain.UserProgress)
    }
}

/** Main's wording for what ran out: the lessons a map writes first, lessons, or help for the day's AI spend. */
private val String?.limitSubject: LimitSubject
    get() =
        when (this) {
            "chapterLessons" -> LimitSubject.MapLessons
            "lessonStart", "generatedLessons" -> LimitSubject.Lessons
            "aiSpend" -> LimitSubject.Help
            else -> LimitSubject.MindMaps
        }

private class ReadWatcher(
    val goalId: UUID,
    val arrived: (chapterIds: List<UUID>, started: Long, wholeList: Boolean) -> Unit,
)

/**
 * Whether a refused Create refuses every other map too: the cap on maps, the day's AI spend, a guest's need for an
 * account. A map's own lessons, or a slow-down, refuse only that one.
 */
fun stopsEveryMap(
    limit: Limit,
    subject: LimitSubject,
): Boolean = limit == Limit.SignUpRequired || (limit is Limit.Reached && (subject == LimitSubject.MindMaps || subject == LimitSubject.Help))

/** A refusal that stops every map ([stopsEveryMap]), as the list's offer words it. */
private fun MutationResult.Failed.pageStop(limit: Limit): MindMapAllowanceStop? {
    val subject = details.ranOut().limitSubject
    if (!stopsEveryMap(limit, subject)) return null
    if (limit == Limit.SignUpRequired) {
        return MindMapAllowanceStop(
            availableAt = null,
            period = null,
            reason = MindMapAllowanceStop.Reason.SIGN_UP_REQUIRED,
            resource = null,
        )
    }
    val fields = (details as? JsonObject)?.get("limit") as? JsonObject

    fun field(name: String) = (fields?.get(name) as? JsonPrimitive)?.contentOrNull
    return MindMapAllowanceStop(
        // The offer's day as the server sent it: on this page the offer gates, and the clock only prints its day.
        availableAt = field("availableAt")?.let { runCatching { Instant.parse(it) }.getOrNull() },
        period = MindMapAllowanceStop.Period.entries.firstOrNull { it.value == field("period") },
        reason = MindMapAllowanceStop.Reason.LIMIT_REACHED,
        resource = if (subject == LimitSubject.Help) MindMapAllowanceStop.Resource.AI_SPEND else MindMapAllowanceStop.Resource.MIND_MAP,
    )
}

/** A refusal's `details.limit.resource`: what ran out. */
private fun JsonElement?.ranOut(): String? =
    (((this as? JsonObject)?.get("limit") as? JsonObject)?.get("resource") as? JsonPrimitive)?.contentOrNull
