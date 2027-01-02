package com.zoonk.android.feature.maps

import com.zoonk.android.data.LoadState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.json.Json
import java.io.File

/**
 * Core's generated drawings, read from the repository as the API serves them, so a test draws the
 * real maps. The module's test task names the folder in `zoonk.baseMaps`.
 */
object FixtureBaseMaps : BaseMaps {
    private val folder by lazy {
        File(
            checkNotNull(System.getProperty("zoonk.baseMaps")) { "Set zoonk.baseMaps in the module's test task" },
        )
    }
    private val drawings = mutableMapOf<String, BaseMap>()
    private val json = Json { ignoreUnknownKeys = true }

    override fun drawing(baseMapId: String) = MutableStateFlow(LoadState.Loaded(drawn(baseMapId)))

    @Synchronized
    override fun drawn(baseMapId: String): BaseMap =
        drawings.getOrPut(
            baseMapId,
        ) { BaseMap(json.decodeFromString(BaseMapDrawing.serializer(), File(folder, "$baseMapId.json").readText())) }

    override suspend fun prepare(baseMapIds: Collection<String>) = Unit
}

/** Drawings that never load, as when the route can't be reached: a map figure shows its list. */
object UnreachableBaseMaps : BaseMaps {
    override fun drawing(baseMapId: String) = MutableStateFlow(LoadState.Empty)

    override fun drawn(baseMapId: String): BaseMap? = null

    override suspend fun prepare(baseMapIds: Collection<String>) = Unit
}
