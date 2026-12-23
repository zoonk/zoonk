package com.zoonk.android.feature.activities.listening

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.util.Base64

@Serializable
private data class StoredLayer(
    val bias: List<Double>,
    val scale: Double,
    val values: String,
)

@Serializable
private data class StoredWeights(
    val blend: StoredLayer,
    val neighbors: StoredLayer,
    val overtones: StoredLayer,
)

internal class Layer(
    val bias: DoubleArray,
    val kernel: DoubleArray,
)

private fun StoredLayer.decode(): Layer {
    val signed = Base64.getDecoder().decode(values)
    return Layer(bias.toDoubleArray(), DoubleArray(signed.size) { signed[it] * scale })
}

/** The web listener's trained weights, from the file it ships. */
internal object NoteWeights {
    val blend: Layer
    val neighbors: Layer
    val overtones: Layer

    init {
        val stream = checkNotNull(NoteWeights::class.java.getResourceAsStream("/com/zoonk/api/note-weights.json"))
        val stored = Json.decodeFromString<StoredWeights>(stream.bufferedReader().use { it.readText() })
        blend = stored.blend.decode()
        neighbors = stored.neighbors.decode()
        overtones = stored.overtones.decode()
    }
}
