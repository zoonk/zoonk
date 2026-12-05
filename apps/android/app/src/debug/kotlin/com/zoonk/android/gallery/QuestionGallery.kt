package com.zoonk.android.gallery

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerCheck
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.CheckedQuestion
import com.zoonk.android.feature.questions.Citation
import com.zoonk.android.feature.questions.Drill
import com.zoonk.android.feature.questions.DrillAnswerNotes
import com.zoonk.android.feature.questions.DrillIdeas
import com.zoonk.android.feature.questions.DrillLessonLink
import com.zoonk.android.feature.questions.DrillNote
import com.zoonk.android.feature.questions.ItemSet
import com.zoonk.android.feature.questions.ItemSetText
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.NumericEntry
import com.zoonk.android.feature.questions.NumericUnit
import com.zoonk.android.feature.questions.PlacementNote
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionAnswer
import com.zoonk.android.feature.questions.QuestionExplain
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.QuestionVerdict
import com.zoonk.android.feature.questions.QuotedSource
import com.zoonk.android.feature.questions.Select
import com.zoonk.android.feature.questions.TrueFalseWords

private val choice =
    Question(
        itemId = "choice",
        format = QuestionFormat.MultipleChoice,
        question = "Which organelle makes most of a cell's **energy**?",
        options = listOf("Ribosome", "Mitochondria", "Golgi apparatus", "Nucleus"),
    )

private val math =
    Question(
        itemId = "math",
        format = QuestionFormat.MultipleChoice,
        question = "Which is the simplest form?",
        context = "Simplify \$x^4 y \\cdot x^2$ when the bill is \$5.",
        options = listOf("\$x^6 y$", "\$C_{A0} = 2$ mol/L", "\$E_a$ = 50 kJ/mol", "costs \$5 or \$10"),
    )

private val code =
    Question(
        itemId = "code",
        format = QuestionFormat.MultipleChoice,
        question = "Which version prints every number in the list?",
        context =
            "A student wrote this program:\n```python\nfor i in range(3):\n    if i > 0:\n" +
                "        print(f\"item {i}\", sorted(values, key=lambda v: v.weight))\n```",
        options =
            listOf(
                "```python\nfor n in numbers:\n    print(n)\n```",
                "```python\nfor n in range(len(numbers) - 1):\n    print(numbers[n])\n```",
                "Use `print(numbers)` once",
            ),
    )

private val severalPicks =
    choice.copy(
        itemId = "several",
        question = "Which of these are prime numbers?",
        options = listOf("2", "9", "11", "15"),
        select = Select.Count(2),
    )

private val statement =
    Question(itemId = "statement", format = QuestionFormat.TrueFalse, question = "The Treaty of Tordesillas was signed in 1494.")

private val order =
    Question(
        itemId = "order",
        format = QuestionFormat.Order,
        question = "Put the steps of mitosis in order.",
        options = listOf("Metaphase", "Prophase", "Telophase", "Anaphase"),
    )

private val pairs =
    Question(
        itemId = "pairs",
        format = QuestionFormat.MatchPairs,
        question = "Match each capital to its country.",
        left = listOf("Lisbon", "Lima", "Canberra"),
        right = listOf("Australia", "Portugal", "Peru"),
    )

private val numeric =
    Question(
        itemId = "numeric",
        format = QuestionFormat.Numeric,
        question = "A shirt costs R$ 80 and is 15% off. How much do you pay?",
        entry = NumericEntry(NumericEntry.Kind.Decimals, places = 2),
        unit = NumericUnit(NumericUnit.Position.Prefix, "R$"),
        context = "| Item | Price |\n| --- | ---: |\n| Shirt | R$ 80 |\n| Discount | 15% |",
    )

private val typed = Question(itemId = "typed", format = QuestionFormat.Typed, question = "What's the chemical symbol for sodium?")

private val citation =
    Citation(
        text = "ENEM 2023",
        title = "ENEM 2023, first day",
        publisher = "INEP",
        url = "https://www.gov.br/inep",
        checkedAt = "2026-10-01T00:00:00Z",
    )

private val longText =
    "Recife's tides shaped where the city grew. ".repeat(14) +
        "Merchants built along the river, and the port's warehouses still stand where the water once reached."

private val drill =
    Drill(
        Drill.Kind.Reteach,
        Drill.Lesson("lesson", "Cell energy", listOf("Mitochondria turn glucose into ATP.", "ATP carries energy around the cell.")),
    )

@Composable
internal fun QuestionChoices() {
    Samples {
        Sample(choice) { QuestionAnswer(choice, TrueFalseWords.TrueFalse, false, null, null, true, {}, {}) }
        Sample(severalPicks) { QuestionAnswer(severalPicks, TrueFalseWords.TrueFalse, false, null, null, true, {}, {}) }
        Sample(choice.copy(itemId = "checked"), graded = true) {
            QuestionAnswer(
                choice,
                TrueFalseWords.TrueFalse,
                false,
                AnswerCheck(Answer.Choice(0), Answer.Choice(1), false),
                null,
                false,
                {},
                {},
            )
        }
    }
}

@Composable
internal fun QuestionMath() {
    Samples {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            ItemSupport(math)
            QuestionTitle(math.question)
            QuestionAnswer(math, TrueFalseWords.TrueFalse, false, null, null, true, {}, {})
        }
        QuestionVerdictSample(
            question = math,
            answer = Answer.Choice(3),
            feedback =
                AnswerFeedback(
                    isCorrect = false,
                    correctAnswer = Answer.Choice(0),
                    explanation = "Add the exponents, as in \$2^5 \\cdot 2^6 = 2^{11}$.",
                    workedSteps = listOf("\$x^4 \\cdot x^2 = x^{4+2}$", "\$x^6 y$"),
                ),
            words = TrueFalseWords.TrueFalse,
        )
    }
}

@Composable
internal fun QuestionCode() {
    Samples {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            ItemSupport(code)
            QuestionTitle(code.question)
            QuestionAnswer(code, TrueFalseWords.TrueFalse, false, null, null, true, {}, {})
        }
        Sample(code.copy(itemId = "code-checked"), graded = true) {
            val check = AnswerCheck(Answer.Choice(1), Answer.Choice(0), false)
            QuestionAnswer(code, TrueFalseWords.TrueFalse, false, check, null, false, {}, {})
        }
    }
}

@Composable
internal fun QuestionStatements() {
    Samples {
        key("blank") {
            var picked by remember { mutableStateOf<Answer?>(null) }
            QuestionAnswer(
                statement,
                TrueFalseWords.RightWrong,
                allowBlank = true,
                check = null,
                draft = picked,
                enabled = true,
                onAnswer = { picked = it },
                onSubmit = {},
            )
        }
        key("checked") {
            QuestionAnswer(
                statement,
                TrueFalseWords.TrueFalse,
                false,
                AnswerCheck(
                    Answer.TrueFalse(false),
                    Answer.TrueFalse(true),
                    false,
                ),
                null,
                false,
                {
                },
                {},
            )
        }
    }
}

@Composable
internal fun QuestionOrderAndPairs() {
    Samples {
        Sample(order) {
            var draft by remember { mutableStateOf<Answer?>(null) }
            QuestionAnswer(order, TrueFalseWords.TrueFalse, false, null, draft, true, { draft = it }, {})
        }
        Sample(order.copy(itemId = "order-checked"), graded = true) {
            QuestionAnswer(
                order,
                TrueFalseWords.TrueFalse,
                false,
                AnswerCheck(
                    Answer.Order(listOf(1, 0, 2, 3)),
                    Answer.Order(listOf(1, 0, 3, 2)),
                    false,
                ),
                null,
                false,
                {
                },
                {},
            )
        }
        Sample(pairs) { QuestionAnswer(pairs, TrueFalseWords.TrueFalse, false, null, null, true, {}, {}) }
    }
}

@Composable
internal fun QuestionFields() {
    Samples {
        Sample(numeric) { QuestionAnswer(numeric, TrueFalseWords.TrueFalse, false, null, null, true, {}, {}) }
        Sample(numeric.copy(itemId = "numeric-checked"), graded = true) {
            QuestionAnswer(numeric, TrueFalseWords.TrueFalse, false, AnswerCheck(Answer.Numeric(68.0), null, true), null, false, {}, {})
        }
        Sample(typed) { QuestionAnswer(typed, TrueFalseWords.TrueFalse, false, null, null, true, {}, {}) }
        Sample(typed.copy(itemId = "typed-checked"), graded = true) {
            QuestionAnswer(
                typed,
                TrueFalseWords.TrueFalse,
                false,
                AnswerCheck(Answer.Text("So"), Answer.Text("Na"), false),
                null,
                false,
                {},
                {},
            )
        }
    }
}

@Composable
internal fun QuestionFeedbacks() {
    Samples {
        QuestionVerdictSample(
            question = numeric.copy(citation = citation),
            answer = Answer.Numeric(64.0),
            feedback =
                AnswerFeedback(
                    isCorrect = false,
                    correctAnswer = Answer.Numeric(68.0),
                    explanation = "15% of R$ 80 is R$ 12, so you pay **R$ 68**.",
                    workedSteps = listOf("0.15 × 80 = 12", "80 − 12 = 68"),
                    savedToNotebook = true,
                ),
            words = TrueFalseWords.TrueFalse,
        ) { DrillAnswerNotes(drill = null, notSure = false, trap = "15% off isn't 15 reais off.") }
        QuestionVerdictSample(
            question = choice,
            answer = Answer.Choice(1),
            feedback = AnswerFeedback(isCorrect = true, hyperdrive = AnswerFeedback.Hyperdrive(4), mistakeFixed = true),
            words = TrueFalseWords.TrueFalse,
        )
        QuestionVerdictSample(
            question = statement,
            answer = Answer.DontKnow,
            feedback = AnswerFeedback(isCorrect = false, blank = true),
            words = TrueFalseWords.RightWrong,
        )
    }
}

@Composable
internal fun QuestionMaterials() {
    Samples {
        PlacementNote()
        QuotedSource(citation)
        ItemSupport(numeric)
        ItemSetText(
            ItemSet(
                id = "set",
                kind = ItemSet.Kind.Text,
                count = 3,
                position = 1,
                title = "The port of Recife",
                text = longText,
                source = "Adapted from IBGE",
            ),
            continued = true,
        )
    }
}

@Composable
internal fun QuestionDrills() {
    Samples {
        DrillNote(Drill(Drill.Kind.NoGuessing), onOpenLesson = null)
        DrillAnswerNotes(drill = Drill(Drill.Kind.NoGuessing), notSure = true, trap = null)
        DrillNote(drill.copy(lesson = drill.lesson?.copy(ideas = emptyList())), onOpenLesson = {})
        DrillIdeas(drill, count = 3)
        DrillLessonLink(drill, onOpenLesson = {})
    }
}

@Composable
private fun Samples(content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(28.dp)) { content() }
}

@Composable
private fun Sample(
    question: Question,
    graded: Boolean = false,
    answer: @Composable () -> Unit,
) {
    key(question.itemId) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            ItemSupport(question.copy(context = null))
            QuestionTitle(question.question, graded = graded)
            answer()
        }
    }
}

/** A checked question's verdict as its bar shows it, then what its Explain adds. */
@Composable
private fun QuestionVerdictSample(
    question: Question,
    answer: Answer,
    feedback: AnswerFeedback,
    words: TrueFalseWords,
    notes: @Composable () -> Unit = {},
) {
    val checked = CheckedQuestion(question, answer, feedback, words)
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        QuestionVerdict(checked, onExplain = {})
        QuestionExplain(checked, notes)
    }
}
