package com.zoonk.android.feature.player.model

import com.zoonk.android.data.recode
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner as ShapeItem

@Serializable
data class SimulationContent(
    val screen: Screen,
    val situation: Situation,
) {
    @Serializable data class Screen(
        val kind: Kind,
        val slot: String? = null,
        val twist: String? = null,
    )

    @Serializable enum class Kind {
        @SerialName("run")
        Run,

        @SerialName("wayBack")
        WayBack,

        @SerialName("rule")
        Rule,

        @SerialName("twist")
        Twist,
    }
}

@Serializable
data class Situation(
    val id: String,
    val beats: List<Beat>,
    val turns: List<Turn>,
    val facts: List<Fact>,
    val quantities: List<Quantity>,
    val records: List<Record>,
    val eachTurn: EachTurn,
    val outcomes: List<Outcome>,
    val readings: List<Reading>,
    val view: View,
    val paths: Paths,
    val wayBack: WayBack,
    val ruleSlots: List<Slot>,
    val twists: List<Twist>,
    val world: World? = null,
) {
    @Serializable data class World(
        val id: String,
        val title: String,
    )

    @Serializable data class Turn(
        val name: String,
        val label: String,
    )

    @Serializable data class EachTurn(
        val start: List<Operation>,
        val end: List<Operation>,
    )

    @Serializable data class Fact(
        val id: String,
        val label: String,
        val unit: Measure,
        val value: JsonElement,
    )

    @Serializable data class Quantity(
        val id: String,
        val label: String,
        val unit: Measure,
        val start: Double,
        val carry: Range? = null,
    )

    @Serializable data class Range(
        val min: Double,
        val max: Double,
        val step: Double,
    )

    @Serializable data class Measure(
        val kind: String,
        val currency: String? = null,
        val minorDigits: Int = 0,
        val decimals: Int = 0,
        val symbol: String = "",
    )

    @Serializable data class Record(
        val id: String,
        val target: String,
        val maxCount: Int,
        val start: Seed? = null,
        val carry: RecordCarry? = null,
    )

    @Serializable data class Seed(
        val amount: Double,
        val count: Int,
        val remaining: Int,
    )

    @Serializable data class RecordCarry(
        val amount: Range,
        val maxRemaining: Int,
    )

    @Serializable data class Predicate(
        val op: String,
        val left: String = "",
        val right: String = "",
        val of: List<Predicate> = emptyList(),
    )

    @Serializable data class Operation(
        val op: String,
        val `when`: Predicate? = null,
        val quantity: String = "",
        val value: String = "",
        val from: String = "",
        val to: String = "",
        val amount: String = "",
        val count: String = "",
        val record: String = "",
        val fact: String = "",
        val beat: String = "",
        val outcome: String = "",
    )

    @Serializable data class Beat(
        val id: String,
        val turn: Int,
        val prompt: String,
        val lines: List<Line> = emptyList(),
        val moves: List<Move>,
    )

    @Serializable data class Line(
        val speaker: String,
        val text: String,
    )

    @Serializable data class Move(
        val id: String,
        val label: String,
        val inputs: List<Input>,
        val ops: List<Operation>,
    )

    @Serializable data class Input(
        val id: String,
        val inRun: Boolean,
        val label: String,
        val min: Double,
        val max: Double,
        val step: Double,
        val start: Double,
        val unit: Measure,
    )

    @Serializable data class Outcome(
        val id: String,
        val kind: String,
        val check: String,
        val title: String,
        val text: String,
        val `when`: Predicate? = null,
    )

    @Serializable data class Reading(
        val id: String,
        val label: String,
        val quantity: String,
        val turn: Int? = null,
        val negative: String? = null,
    )

    @Serializable data class View(
        val kind: String,
        val alt: String = "",
        val items: List<ShapeItem> = emptyList(),
        val fact: String = "",
        val factLabel: String = "",
        val quantity: String = "",
        val quantityLabel: String = "",
        val readings: List<String> = emptyList(),
    )

    @Serializable data class Paths(
        val tempting: List<Choice>,
        val sound: List<Choice>,
    )

    @Serializable data class Choice(
        val beat: String,
        val move: String,
        val inputs: Map<String, Double> = emptyMap(),
        val tagged: Boolean? = null,
    )

    @Serializable data class WayBack(
        val afterBite: String,
        val afterSound: String,
        val readings: List<String>,
    )

    @Serializable data class Slot(
        val id: String,
        val prompt: String,
        val triggers: List<Trigger>,
        val actions: List<Action>,
        val words: Words,
        val practice: Practice,
        val readout: Readout,
    )

    @Serializable data class Trigger(
        val id: String,
        val label: String,
        val move: String,
    )

    @Serializable data class Action(
        val id: String,
        val label: String,
        val input: Input,
        val ops: List<Operation>,
    )

    @Serializable data class Words(
        val beforeTrigger: String,
        val beforeAction: String,
        val afterAmount: String? = null,
    )

    @Serializable data class Practice(
        val choices: List<Choice>,
        val facts: Map<String, JsonElement> = emptyMap(),
    )

    @Serializable data class Readout(
        val reading: String,
        val text: String,
    )

    @Serializable data class Twist(
        val id: String,
        val kind: String,
        val prompt: String,
        val facts: Map<String, JsonElement>,
        val accept: List<String> = emptyList(),
        val options: List<Option> = emptyList(),
        val choices: List<Choice> = emptyList(),
        val reading: String = "",
    )

    @Serializable data class Option(
        val id: String,
        val text: String,
        val value: Double,
    )
}

fun Situation.Measure.format(
    value: Double,
    locale: java.util.Locale,
): String {
    if (kind == "money") {
        val amount =
            java.math.BigDecimal
                .valueOf(value)
                .movePointLeft(minorDigits)
        return java.text.NumberFormat
            .getCurrencyInstance(locale)
            .apply {
                currency = java.util.Currency.getInstance(this@format.currency)
                maximumFractionDigits = minorDigits
                minimumFractionDigits = if (amount.stripTrailingZeros().scale() <= 0) 0 else minorDigits
            }.format(amount)
    }
    val number =
        java.text.NumberFormat
            .getInstance(locale)
            .apply { maximumFractionDigits = decimals }
            .format(value)
    return if (symbol.isEmpty()) number else "$number\u00a0$symbol"
}

data class SituationEngine(
    val beats: List<Situation.Beat>,
    val turns: List<Situation.Turn>,
    val quantities: List<Situation.Quantity>,
    val outcomes: List<Outcome>,
    val facts: List<Situation.Fact> = emptyList(),
    val records: List<Situation.Record> = emptyList(),
    val ruleSlots: List<Situation.Slot> = emptyList(),
    val eachTurn: Situation.EachTurn = Situation.EachTurn(emptyList(), emptyList()),
) {
    data class Outcome(
        val id: String,
        val check: String? = null,
        val condition: Situation.Predicate? = null,
    )
}

fun Situation.engine() =
    SituationEngine(
        beats,
        turns,
        quantities,
        outcomes.map { SituationEngine.Outcome(it.id, it.check, it.`when`) },
        facts,
        records,
        ruleSlots,
        eachTurn,
    )

fun ChapterCase.caseSituation() =
    SituationEngine(
        beats =
            beats.map { beat ->
                Situation.Beat(
                    beat.id,
                    turn = 0,
                    prompt = beat.prompt,
                    moves =
                        beat.moves.map { move ->
                            Situation.Move(move.id, move.label, emptyList(), move.ops.recode())
                        },
                )
            },
        turns = listOf(Situation.Turn(setting, setting)),
        quantities = meters.map { Situation.Quantity(it.id, it.label, Situation.Measure("count"), it.start.toDouble()) },
        outcomes = outcomes.map { SituationEngine.Outcome(it.id) },
    )
