package com.zoonk.android.feature.mindmaps

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.LibraryMindMapSave
import com.zoonk.api.models.MindMapRequestAnswer
import com.zoonk.api.models.MindMapRequestInput
import com.zoonk.api.models.MindMapRetryInput
import com.zoonk.api.models.MindMapShare
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.OwnMindMap
import com.zoonk.api.models.OwnMindMaps
import com.zoonk.api.models.PublicMindMap
import com.zoonk.api.models.SharedMindMap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.time.Clock
import java.util.UUID

interface OwnMindMapApi {
    suspend fun list(session: AuthenticatedSession): OwnMindMaps

    suspend fun map(
        session: AuthenticatedSession,
        id: UUID,
    ): OwnMindMap

    /** A model call when the words are new: only from the learner's tap. */
    suspend fun request(
        session: AuthenticatedSession,
        input: MindMapRequestInput,
    ): MindMapRequestAnswer

    /** The failed map's own request again, words and files as first sent: only from the learner's tap. */
    suspend fun retry(
        session: AuthenticatedSession,
        id: UUID,
        clientKey: UUID,
    ): MindMapRequestAnswer

    suspend fun delete(
        session: AuthenticatedSession,
        id: UUID,
    )

    suspend fun share(
        session: AuthenticatedSession,
        id: UUID,
    ): MindMapShare

    suspend fun stopSharing(
        session: AuthenticatedSession,
        id: UUID,
    )

    suspend fun library(
        session: AuthenticatedSession?,
        slug: String,
    ): PublicMindMap

    suspend fun saveLibrary(
        session: AuthenticatedSession,
        slug: String,
    ): OwnMindMap

    /** The learner's row for the public map at [slug], or none: that one map, not their whole list. */
    suspend fun savedLibrary(
        session: AuthenticatedSession,
        slug: String,
    ): LibraryMindMapSave

    suspend fun shared(
        session: AuthenticatedSession?,
        code: String,
    ): SharedMindMap
}

class LiveOwnMindMapApi(
    private val api: ApiClients,
) : OwnMindMapApi {
    override suspend fun list(session: AuthenticatedSession) = perform { api.clients(session).mindMaps.listOwnMindMaps() }

    override suspend fun map(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform { api.clients(session).mindMaps.getOwnMindMap(id) }

    override suspend fun request(
        session: AuthenticatedSession,
        input: MindMapRequestInput,
    ) = perform { api.clients(session).mindMaps.createMindMap(input) }

    override suspend fun retry(
        session: AuthenticatedSession,
        id: UUID,
        clientKey: UUID,
    ) = perform { api.clients(session).mindMaps.retryMindMap(id, MindMapRetryInput(clientKey)) }

    override suspend fun delete(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform { api.clients(session).mindMaps.deleteOwnMindMap(id) }

    override suspend fun share(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform { api.clients(session).mindMaps.shareMindMap(id) }

    override suspend fun stopSharing(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform { api.clients(session).mindMaps.stopSharingMindMap(id) }

    override suspend fun library(
        session: AuthenticatedSession?,
        slug: String,
    ) = perform { api.clients(session).mindMaps.getLibraryMindMap(slug) }

    override suspend fun saveLibrary(
        session: AuthenticatedSession,
        slug: String,
    ) = perform { api.clients(session).mindMaps.saveLibraryMindMap(slug) }.mindMap

    override suspend fun savedLibrary(
        session: AuthenticatedSession,
        slug: String,
    ) = perform { api.clients(session).mindMaps.getSavedLibraryMindMap(slug) }

    override suspend fun shared(
        session: AuthenticatedSession?,
        code: String,
    ) = perform { api.clients(session).mindMaps.getSharedMindMap(code) }
}

/** What asking for a map came to. */
sealed interface MindMapAsked {
    /** The learner's map: ready at once, or being read and drawn, or not drawn, which it says itself. */
    data class Made(
        val map: OwnMindMap,
        /** The onboarding missions making it finished, played over the map once it opens. */
        val missions: OnboardingMissions? = null,
    ) : MindMapAsked

    /** The words or the material can't go further now: [resource] is what ran out (`assist` for reading the words, `mindMap`, `upload`). */
    data class Refused(
        val limit: Limit,
        val resource: String? = null,
    ) : MindMapAsked

    /** Attached material that's no longer the learner's to map. */
    data class MaterialGone(
        val sourceIds: Set<String>,
    ) : MindMapAsked

    /** The request didn't come through: the same words can go again. */
    data object Unreachable : MindMapAsked
}

/**
 * The learner's own mind maps (made from their words or material, reused or saved), the public ones
 * anyone opens by their address, and private ones shared by a link. Asking for a map is a model call,
 * so only from the learner's tap.
 */
class OwnMindMapStore(
    private val api: OwnMindMapApi,
    private val cache: AppCache,
    private val clock: Clock = Clock.systemUTC(),
) {
    val list: Resource<OwnMindMaps> =
        cache.resource(Audience.SignedIn) { session -> session?.let { api.list(it) } }

    /** One of the learner's maps; read again while it's on its way, and each read keeps the list's row in step. */
    val map: KeyedResources<UUID, OwnMindMap> =
        cache.keyed(Audience.SignedIn) { session, id -> session?.let { api.map(it, id).also(::listed) } }

    /** A public map by its address, the same for everyone. */
    val library: KeyedResources<String, PublicMindMap> =
        cache.keyed(Audience.Everyone) { session, slug -> api.library(session, slug) }

    /** Whether the learner keeps the public map at [slug], asked for that map alone once its page shows. */
    val librarySave: KeyedResources<String, LibraryMindMapSave> =
        cache.keyed(Audience.SignedIn) { session, slug -> session?.let { api.savedLibrary(it, slug) } }

    /** A private map shared by its link: read again on each visit, so it stops opening once sharing stops. */
    val shared: KeyedResources<String, SharedMindMap> =
        cache.keyed(Audience.Everyone) { session, code -> api.shared(session, code) }

    /** [clientKey] is new for each new ask and kept when one is sent again unanswered, so it makes one map. */
    suspend fun request(
        clientKey: UUID,
        language: String,
        words: String?,
        sourceIds: List<UUID>,
    ): MindMapAsked? {
        val written = MindMapRequestInput.Language.entries.firstOrNull { it.value == language } ?: MindMapRequestInput.Language.EN
        val input = MindMapRequestInput(clientKey, written, sourceIds.ifEmpty { null }, words)
        return asked(
            cache.request(invalidating = setOf(DataDomain.Allowance, DataDomain.OwnMindMaps), replacing = {
                listOf(map[it.mindMap.id].replacing(it.mindMap))
            }) { api.request(it, input) },
        )
    }

    /**
     * A failed map's request sent again as the learner first sent it, its files checked again, so nobody attaches
     * anything twice; [clientKey] is kept when a press is sent again unanswered, so it makes one request.
     */
    suspend fun retry(
        id: UUID,
        clientKey: UUID,
    ): MindMapAsked? =
        asked(
            cache.request(invalidating = setOf(DataDomain.Allowance, DataDomain.OwnMindMaps), replacing = {
                listOf(map[it.mindMap.id].replacing(it.mindMap))
            }) { api.retry(it, id, clientKey) },
        )

    private fun asked(result: MutationResult<MindMapRequestAnswer>): MindMapAsked? =
        when (result) {
            is MutationResult.Done -> {
                list.invalidate()
                MindMapAsked.Made(result.value.mindMap, result.value.onboardingMissions)
            }

            is MutationResult.Failed -> {
                refusal(result)
            }

            MutationResult.Obsolete -> {
                null
            }
        }

    private fun refusal(result: MutationResult.Failed): MindMapAsked {
        val details = result.details as? JsonObject
        if (result.code == "MATERIAL_UNAVAILABLE") {
            val ids = (details?.get("sourceIds") as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty()
            return MindMapAsked.MaterialGone(ids.toSet())
        }
        val limit = Limit.of(result, clock.instant()) ?: return MindMapAsked.Unreachable
        val resource = ((details?.get("limit") as? JsonObject)?.get("resource") as? JsonPrimitive)?.contentOrNull
        return MindMapAsked.Refused(limit, resource)
    }

    /** Takes the map off the learner's list; a public map stays for everyone else. */
    suspend fun delete(id: UUID): MutationResult<Unit> =
        cache.save {
            val result = cache.mutate(invalidating = setOf(DataDomain.OwnMindMaps)) { api.delete(it, id) }
            if (result is MutationResult.Done) {
                list.update { maps -> maps.copy(mindMaps = maps.mindMaps.filterNot { it.id == id }) }
                map.invalidate { it == id }
                librarySave.update({ true }) { if (it.mindMapId == id) LibraryMindMapSave(null) else it }
            }
            result
        }

    /** A public map's address, or a private map's new link, kept on the map wherever it shows. */
    suspend fun share(id: UUID): MutationResult<MindMapShare> =
        cache.save {
            val result = cache.mutate { api.share(it, id) }
            if (result is MutationResult.Done) changed(id) { it.copy(shareCode = result.value.shareCode) }
            result
        }

    /** The link stops opening at once. */
    suspend fun stopSharing(id: UUID): MutationResult<Unit> =
        cache.save {
            val result = cache.mutate { api.stopSharing(it, id) }
            if (result is MutationResult.Done) changed(id) { it.copy(shareCode = null) }
            result
        }

    /** Keeps a public map in the learner's list; free, and saving it again changes nothing. */
    suspend fun saveLibrary(slug: String): MutationResult<OwnMindMap> =
        cache.save {
            val result =
                cache.mutate(
                    invalidating = setOf(DataDomain.OwnMindMaps),
                    replacing = { listOf(map[it.id].replacing(it), librarySave[slug].replacing(LibraryMindMapSave(it.id))) },
                ) {
                    api.saveLibrary(it, slug)
                }
            if (result is MutationResult.Done) list.invalidate()
            result
        }

    private fun changed(
        id: UUID,
        change: (OwnMindMap) -> OwnMindMap,
    ) {
        map[id].update(change)
        list.update { maps -> maps.copy(mindMaps = maps.mindMaps.map { if (it.id == id) change(it) else it }) }
    }

    /** A map read on its own is newer than its row in the list, which takes it; a map the list doesn't have yet joins it on its next read. */
    private fun listed(read: OwnMindMap) {
        val maps = list.state.value.value ?: return
        if (maps.mindMaps.none { it.id == read.id }) return
        list.update { current -> current.copy(mindMaps = current.mindMaps.map { if (it.id == read.id) read else it }) }
    }
}

/** Whether the map is still being read or drawn, so its screen reads it again. */
val OwnMindMap.onItsWay: Boolean get() = status == OwnMindMap.Status.READING || status == OwnMindMap.Status.DRAWING
