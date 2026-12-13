package com.zoonk.android.feature.player.model

import com.zoonk.api.ApiJson
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

data class TitledTip(
    val title: String,
    val tip: GrammarTip,
)

fun grammarTip(
    name: String,
    sameLanguage: Boolean = false,
): TitledTip {
    val text = requireNotNull(object {}.javaClass.getResource("/fixtures/grammar-tips.json")).readText()
    val written =
        ApiJson
            .parseToJsonElement(text)
            .jsonObject
            .getValue(name)
            .jsonObject
    val tip = ApiJson.decodeFromJsonElement(GrammarTip.serializer(), JsonObject(written - "title"))
    return TitledTip(
        written.getValue("title").jsonPrimitive.content,
        if (sameLanguage) tip.copy(steps = tip.steps.map { it.copy(translation = null) }) else tip,
    )
}
