package com.zoonk.android.ui.components

import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.descriptors.buildClassSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonEncoder
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * A kind this version doesn't know, or a known one with a layout it doesn't, reads as [Unknown], which draws nothing, so a
 * newer server never fails the screen it's on.
 */
@Serializable(with = LessonVisualSerializer::class)
sealed interface LessonVisual {
    val title: String?

    @Serializable
    data class Chart(
        val chart: Kind,
        override val title: String,
        val categoryLabel: String,
        val valueLabel: String,
        val categories: List<String>,
        val series: List<Series>,
        val unit: String? = null,
        val axisStart: Double? = null,
        val source: String? = null,
        val sourceUrl: String? = null,
        /** The learner's own file the numbers came from; its name comes only to them. */
        val fileId: String? = null,
        val fileName: String? = null,
    ) : LessonVisual {
        @Serializable
        enum class Kind {
            @SerialName("bar")
            Bar,

            @SerialName("line")
            Line,
        }

        @Serializable
        data class Series(
            val name: String,
            val values: List<Double>,
        )
    }

    @Serializable
    data class Timeline(
        override val title: String,
        val events: List<Event>,
    ) : LessonVisual {
        @Serializable
        data class Event(
            val date: String,
            val label: String,
            val detail: String? = null,
        )
    }

    @Serializable
    data class Plot(
        override val title: String,
        val xLabel: String,
        val yLabel: String,
        val series: List<Series>,
        val xUnit: String? = null,
        val yUnit: String? = null,
        val references: List<Reference> = emptyList(),
        val source: String? = null,
        val sourceUrl: String? = null,
        /** The learner's own file the numbers came from; its name comes only to them. */
        val fileId: String? = null,
        val fileName: String? = null,
    ) : LessonVisual {
        @Serializable
        enum class Mark {
            @SerialName("points")
            Points,

            @SerialName("line")
            Line,

            @SerialName("lineWithPoints")
            LineWithPoints,
        }

        @Serializable
        data class Series(
            val name: String,
            val mark: Mark,
            val points: List<Point>,
        )

        @Serializable
        data class Point(
            val x: Double,
            val y: Double,
            val label: String? = null,
        )

        @Serializable
        data class Reference(
            val label: String,
            val y: Double,
        )
    }

    /**
     * A thematic map: each listed region of [baseMapId]'s drawing filled by its class, ordered ranges
     * lowest first or categories in their legend's order. Ranges have a value on every region or on none.
     */
    @Serializable
    data class Map(
        override val title: String,
        val baseMapId: String,
        val scale: Scale,
        val classes: List<Class>,
        val unit: String? = null,
        val source: String? = null,
        val sourceUrl: String? = null,
        /** The learner's own file the numbers came from; its name comes only to them. */
        val fileId: String? = null,
        val fileName: String? = null,
    ) : LessonVisual {
        @Serializable
        enum class Scale {
            @SerialName("ranges")
            Ranges,

            @SerialName("categories")
            Categories,
        }

        @Serializable
        data class Class(
            val label: String,
            val regions: List<Region>,
            val upTo: Double? = null,
        )

        @Serializable
        data class Region(
            val id: String,
            val name: String,
            val value: Double? = null,
        )
    }

    @Serializable
    data object Unknown : LessonVisual {
        override val title: String? get() = null
    }
}

internal object LessonVisualSerializer : KSerializer<LessonVisual> {
    override val descriptor: SerialDescriptor = buildClassSerialDescriptor("LessonVisual")

    override fun deserialize(decoder: Decoder): LessonVisual {
        val input = decoder as JsonDecoder
        val element = input.decodeJsonElement()
        val serializer = KINDS[element.jsonObject["kind"]?.jsonPrimitive?.contentOrNull] ?: return LessonVisual.Unknown
        return try {
            input.json.decodeFromJsonElement(serializer, element)
        } catch (_: SerializationException) {
            LessonVisual.Unknown
        }
    }

    override fun serialize(
        encoder: Encoder,
        value: LessonVisual,
    ) {
        val output = encoder as JsonEncoder
        val (kind, element) =
            when (value) {
                is LessonVisual.Chart -> "chart" to output.json.encodeToJsonElement(LessonVisual.Chart.serializer(), value)
                is LessonVisual.Timeline -> "timeline" to output.json.encodeToJsonElement(LessonVisual.Timeline.serializer(), value)
                is LessonVisual.Plot -> "plot" to output.json.encodeToJsonElement(LessonVisual.Plot.serializer(), value)
                is LessonVisual.Map -> "map" to output.json.encodeToJsonElement(LessonVisual.Map.serializer(), value)
                LessonVisual.Unknown -> null to JsonObject(emptyMap())
            }
        output.encodeJsonElement(kind?.let { JsonObject(mapOf("kind" to JsonPrimitive(it)) + element.jsonObject) } ?: element)
    }

    private val KINDS: Map<String?, KSerializer<out LessonVisual>> =
        mapOf(
            "chart" to LessonVisual.Chart.serializer(),
            "timeline" to LessonVisual.Timeline.serializer(),
            "plot" to LessonVisual.Plot.serializer(),
            "map" to LessonVisual.Map.serializer(),
        )
}
