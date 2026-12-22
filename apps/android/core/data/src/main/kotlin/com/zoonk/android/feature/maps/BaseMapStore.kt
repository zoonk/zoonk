package com.zoonk.android.feature.maps

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.perform
import com.zoonk.android.data.recode
import com.zoonk.api.ApiJson
import com.zoonk.api.models.BaseMapGeometry
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlin.time.Duration.Companion.days

/** The public API's base-map drawings, the same for everyone. */
fun interface BaseMapApi {
    suspend fun drawing(baseMapId: String): BaseMapDrawing
}

class LiveBaseMapApi(
    private val api: ApiClients,
) : BaseMapApi {
    override suspend fun drawing(baseMapId: String) =
        perform { api.clients(null).library.getBaseMap(baseMapId) }.recode<BaseMapGeometry, BaseMapDrawing>()
}

/** The drawings maps sit on, as the figures that draw them read them. */
interface BaseMaps {
    /** [baseMapId]'s drawing once a load brought it; null while it hasn't, or couldn't. */
    fun drawn(baseMapId: String): BaseMap?

    fun drawing(baseMapId: String): StateFlow<LoadState<BaseMap>>

    /** Loads each drawing in [baseMapIds] that isn't here or is a day old, and returns once every one has loaded or failed. */
    suspend fun prepare(baseMapIds: Collection<String>)
}

/**
 * One request per drawing, shared by every lesson, question and map activity that names it. A
 * screen's own load waits for its maps ([prepareFor]), so a figure is laid out once, drawn or as its
 * list when its drawing failed; the next load asks again.
 */
class BaseMapStore(
    cache: AppCache,
    api: BaseMapApi,
) : BaseMaps {
    private val drawings =
        cache.keyed<String, BaseMap>(Audience.Everyone, maxAge = 1.days) { _, baseMapId ->
            // A world map is a few hundred kilobytes of path data to parse.
            withContext(Dispatchers.Default) { BaseMap(api.drawing(baseMapId)) }
        }

    override fun drawing(baseMapId: String) = drawings[baseMapId].state

    override fun drawn(baseMapId: String): BaseMap? = (drawing(baseMapId).value as? LoadState.Loaded)?.value

    override suspend fun prepare(baseMapIds: Collection<String>) =
        coroutineScope {
            baseMapIds.distinct().map { async { drawings[it].load() } }.awaitAll()
            Unit
        }
}

/** Loads the drawings every map in [value] names (a visual's or a map activity's) before it's shown, and returns it. */
suspend inline fun <reified T> BaseMaps.prepareFor(value: T): T {
    prepare(baseMapIds(ApiJson.encodeToString(value)))
    return value
}

fun baseMapIds(json: String): Set<String> = BASE_MAP_ID.findAll(json).map { it.groupValues[1] }.toSet()

private val BASE_MAP_ID = Regex("\"baseMapId\":\"([^\"]+)\"")
