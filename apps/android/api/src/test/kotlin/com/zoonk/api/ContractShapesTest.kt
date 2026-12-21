package com.zoonk.api

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class ContractShapesTest {
    /**
     * The generator flattens a union inside `allOf` into its last variant and still compiles, so every other variant fails to
     * decode; such a schema is read as JSON (`schemaMappings`), which generates no model.
     */
    @Test
    fun aUnionExtendedWithMoreFieldsIsReadAsJson() {
        val schemas =
            ApiJson
                .parseToJsonElement(File(System.getProperty("zoonk.contract").orEmpty()).readText())
                .jsonObject
                .getValue("components")
                .jsonObject
                .getValue("schemas")
                .jsonObject
        val unions = schemas.filterValues { "oneOf" in it.jsonObject || "anyOf" in it.jsonObject }.keys
        val extended =
            schemas
                .filterValues { schema ->
                    (schema.jsonObject["allOf"] as? List<*>).orEmpty().any { part ->
                        (part as? JsonObject)
                            ?.get("\$ref")
                            ?.jsonPrimitive
                            ?.content
                            ?.substringAfterLast('/') in unions
                    }
                }.keys

        assertEquals(emptyList<String>(), extended.filter { name -> generated(name) })
    }

    private fun generated(name: String) =
        try {
            Class.forName("com.zoonk.api.models.$name")
            true
        } catch (_: ClassNotFoundException) {
            false
        }
}
