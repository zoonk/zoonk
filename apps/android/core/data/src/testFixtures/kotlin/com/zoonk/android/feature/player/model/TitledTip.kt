package com.zoonk.android.feature.player.model

import com.zoonk.api.ApiJson
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** A grammar tip with its title, as a writer returned it. */
data class TitledTip(
    val title: String,
    val tip: GrammarTip,
)

/**
 * A real grammar tip from `fixtures/grammar-tips.json` by [name]: `spanish`, `english` (for a Portuguese reader, with a
 * mistake), `chinese` (romanized), `chinese-mistake`, `hebrew`, `german` (two marks) or `german-reorder` (a word-order mistake). [sameLanguage] drops the
 * translations, as for a learner who reads the app in the tip's language.
 */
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
