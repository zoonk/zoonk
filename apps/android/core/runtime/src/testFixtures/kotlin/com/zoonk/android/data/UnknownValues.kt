package com.zoonk.android.data

import com.zoonk.api.ApiJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.serializer
import java.io.File

/** What the API sends for a value it started sending after this build came out. */
const val FUTURE_VALUE = "aValueFromTheFuture"

/**
 * An answer as the API sends it, with [field] holding a value this build doesn't know: `GoalMission.kind` for an enum, by its
 * schema and path (`Checkpoint.questions.format`, without its lists), or `GoalMission.opens` for a union. The rest is the
 * least the contract requires, so a test changes what its screen needs.
 *
 * `unknown-values.json` lists the fields the contract check stops asking about, and `scripts/unknown-values.test.mts` finds the
 * tests that prove them by these calls, so the name is written out where it's called.
 */
inline fun <reified T> unknownValue(field: String): T = ApiJson.decodeFromJsonElement(serializer<T>(), unknownAnswer(field))

/** The same answer with the first value the contract has there, for a screen that shows any value alike. */
inline fun <reified T> knownValue(field: String): T =
    ApiJson.decodeFromJsonElement(serializer<T>(), ApiContract.withKnown(field.substringBefore('.'), field))

/** The same before it's decoded, for a test whose API answers with it. */
fun unknownAnswer(field: String): JsonElement = ApiContract.withUnknown(field.substringBefore('.'), field)

/** An answer with a value this build doesn't know, and [known], the same answer with the first value the contract has there. */
data class UnknownAnswer(
    val field: String,
    val unknown: JsonElement,
    val known: JsonElement,
)

/**
 * The same for every enum and union anywhere inside [schema]: for a screen that decides once for all of its content. A test
 * checks that [UnknownAnswer.known] shows what the unknown one leaves out, or it would pass on an answer nothing can show.
 */
fun unknownValuesInside(schema: String): List<UnknownAnswer> = ApiContract.withEachUnknown(schema)

object ApiContract {
    private val schemas: JsonObject by lazy {
        ApiJson
            .parseToJsonElement(File(System.getProperty("zoonk.apiContract").orEmpty()).readText())
            .jsonObject
            .getValue("components")
            .jsonObject
            .getValue("schemas")
            .jsonObject
    }

    fun withUnknown(
        schema: String,
        field: String,
    ): JsonElement = written(reference(schema), place(schema, field).route, ::unknown)

    fun withKnown(
        schema: String,
        field: String,
    ): JsonElement = written(reference(schema), place(schema, field).route, ::value)

    private fun place(
        schema: String,
        field: String,
    ) = places(schema).firstOrNull { it.field == field } ?: error("The contract has no enum or union $field")

    fun withEachUnknown(schema: String): List<UnknownAnswer> =
        places(schema).filter { it.isChoice }.map { place ->
            UnknownAnswer(
                place.field,
                unknown = written(reference(schema), place.route, ::unknown),
                known = written(reference(schema), place.route, ::value),
            )
        }

    private fun unknown(schema: JsonObject): JsonElement =
        schema.resolved().fallbackTag?.let { JsonObject(mapOf(it to JsonPrimitive(FUTURE_VALUE))) } ?: JsonPrimitive(FUTURE_VALUE)

    private sealed interface Hop {
        data class Property(
            val name: String,
        ) : Hop

        data object Item : Hop

        data object Entry : Hop

        data class Variant(
            val index: Int,
        ) : Hop
    }

    private class Place(
        val field: String,
        val route: List<Hop>,
        /** False for an enum with one value so far, which only a test that names it feeds. */
        val isChoice: Boolean = true,
    )

    /** Every enum and every tagged union under [schema], each by the first way to it. */
    private fun places(schema: String): List<Place> {
        val found = mutableListOf<Place>()
        val seen = mutableSetOf<String>()

        fun walk(
            value: JsonObject,
            owner: String,
            path: List<String>,
            route: List<Hop>,
        ) {
            val name = (listOf(owner) + path).joinToString(".")
            val target = value["\$ref"]?.jsonPrimitive?.content?.substringAfterLast('/')
            if (target != null) {
                val resolved = schemas.getValue(target).jsonObject
                when {
                    resolved.isEnum -> found += Place(name, route, resolved.isChoice)
                    seen.add(target) -> walk(resolved, target, emptyList(), route)
                }
                return
            }
            value["allOf"]?.jsonArray?.forEach { walk(it.jsonObject, owner, path, route) }
            if (value.isEnum) found += Place(name, route, value.isChoice)
            value.variants?.let { variants ->
                if (variants.any { it.resolved().isFallback }) found += Place(name, route)
                variants.forEachIndexed { index, variant ->
                    if (!variant.resolved().isFallback) walk(variant, owner, path, route + Hop.Variant(index))
                }
            }
            value.objectOrNull("properties")?.forEach { (key, property) ->
                walk(property.jsonObject, owner, path + key, route + Hop.Property(key))
            }
            value.objectOrNull("items")?.let { walk(it, owner, path, route + Hop.Item) }
            value.objectOrNull("additionalProperties")?.let { walk(it, owner, path, route + Hop.Entry) }
        }

        walk(reference(schema), schema, emptyList(), emptyList())
        return found
    }

    private fun written(
        schema: JsonObject,
        route: List<Hop>,
        end: (JsonObject) -> JsonElement,
    ): JsonElement {
        val hop = route.firstOrNull() ?: return end(schema)
        val value = schema.resolved()
        val rest = route.drop(1)
        return when (hop) {
            is Hop.Property -> {
                val property =
                    value
                        .getValue("properties")
                        .jsonObject
                        .getValue(hop.name)
                        .jsonObject
                JsonObject(value.requiredFields() + (hop.name to written(property, rest, end)))
            }

            Hop.Item -> {
                JsonArray(listOf(written(value.getValue("items").jsonObject, rest, end)))
            }

            Hop.Entry -> {
                JsonObject(mapOf("key" to written(value.getValue("additionalProperties").jsonObject, rest, end)))
            }

            is Hop.Variant -> {
                written(value.variants!![hop.index], rest, end)
            }
        }
    }

    private fun JsonObject.requiredFields(): Map<String, JsonElement> {
        val properties = objectOrNull("properties").orEmpty()
        return get("required")
            ?.jsonArray
            .orEmpty()
            .map { it.jsonPrimitive.content }
            .associateWith { least(properties.getValue(it).jsonObject) }
    }

    /** The least the contract allows here. */
    private fun least(schema: JsonObject): JsonElement =
        if (schema["nullable"]?.jsonPrimitive?.content ==
            "true"
        ) {
            JsonNull
        } else {
            value(schema)
        }

    /** The first value the contract has here, for a place that may also be empty. */
    private fun value(schema: JsonObject): JsonElement {
        val value = schema.resolved()
        value["enum"]?.jsonArray?.let { return it.first() }
        value.variants?.let { return least(it.first()) }
        return when (value["type"]?.jsonPrimitive?.contentOrNull) {
            "array" -> {
                val size = value["minItems"]?.jsonPrimitive?.intOrNull ?: 0
                JsonArray(List(size) { least(value.getValue("items").jsonObject) })
            }

            "boolean" -> {
                JsonPrimitive(false)
            }

            "integer", "number" -> {
                value["minimum"] ?: JsonPrimitive(1)
            }

            "string" -> {
                JsonPrimitive(
                    when (value["format"]?.jsonPrimitive?.content) {
                        "uuid" -> "00000000-0000-4000-8000-000000000001"
                        "date-time" -> "2026-01-01T12:00:00.000Z"
                        "date" -> "2026-01-01"
                        "uri" -> "https://www.zoonk.com"
                        else -> "words"
                    },
                )
            }

            else -> {
                JsonObject(value.requiredFields())
            }
        }
    }

    private fun reference(schema: String) = JsonObject(mapOf("\$ref" to JsonPrimitive("#/components/schemas/$schema")))

    private fun JsonObject.resolved(): JsonObject {
        get("\$ref")?.let { return schemas.getValue(it.jsonPrimitive.content.substringAfterLast('/')).jsonObject.resolved() }
        val parts = get("allOf")?.jsonArray?.map { it.jsonObject.resolved() } ?: return this
        return parts.singleOrNull() ?: JsonObject(
            mapOf(
                "properties" to JsonObject(parts.map { it.objectOrNull("properties").orEmpty() }.reduce { all, next -> all + next }),
                "required" to JsonArray(parts.flatMap { it["required"]?.jsonArray.orEmpty() }),
            ),
        )
    }

    private fun JsonObject.objectOrNull(key: String) = get(key) as? JsonObject

    private val JsonObject.variants: List<JsonObject>?
        get() = (get("oneOf") ?: get("anyOf"))?.jsonArray?.map { it.jsonObject }

    private val JsonObject.isChoice: Boolean
        get() = get("enum")?.jsonArray.orEmpty().count { it !is JsonNull } > 1

    /** Words the API can add to: the tag of a union's variant is closed, since a new one is a new variant. */
    private val JsonObject.isEnum: Boolean
        get() = isChoice || (get("enum")?.jsonArray?.any { it.jsonPrimitive.isString } == true && get("x-zoonk-closed-enum") == null)

    /** The variant the generators fall back to for a tag newer than the build, which the API never sends. */
    private val JsonObject.isFallback: Boolean
        get() = objectOrNull("properties").orEmpty().values.any { it.jsonObject.isFallbackTag }

    private val JsonObject.isFallbackTag: Boolean
        get() = get("enum")?.jsonArray.orEmpty().any { it.jsonPrimitive.contentOrNull == "__unknown_api_union_tag__" }

    private val JsonObject.fallbackTag: String?
        get() =
            variants
                ?.map { it.resolved().objectOrNull("properties").orEmpty() }
                ?.firstNotNullOfOrNull { properties -> properties.entries.firstOrNull { it.value.jsonObject.isFallbackTag }?.key }
}
