package com.zoonk.android.feature.questions

import com.zoonk.api.models.ChoiceAnswer
import com.zoonk.api.models.ChoiceAnswerDontKnow
import com.zoonk.api.models.ChoiceAnswerIsTrue
import com.zoonk.api.models.ChoiceAnswerSelectedIndex
import com.zoonk.api.models.ChoiceAnswerSelectedIndexes
import com.zoonk.api.models.MatchAnswer
import com.zoonk.api.models.OrderAnswer
import com.zoonk.api.models.TapAnswer

/** The answer placement and test-outs take; a number or text never comes from a tap. */
fun Answer.tap(): TapAnswer? =
    when (this) {
        is Answer.Choice -> choice(ChoiceAnswer.ChoiceAnswerSelectedIndexValue(ChoiceAnswerSelectedIndex(index.toLong())))
        is Answer.Choices -> choice(ChoiceAnswer.ChoiceAnswerSelectedIndexesValue(ChoiceAnswerSelectedIndexes(indexes.map(Int::toLong))))
        is Answer.TrueFalse -> choice(ChoiceAnswer.ChoiceAnswerIsTrueValue(ChoiceAnswerIsTrue(isTrue)))
        Answer.DontKnow -> choice(ChoiceAnswer.ChoiceAnswerDontKnowValue(ChoiceAnswerDontKnow(dontKnow = true)))
        is Answer.Matches -> TapAnswer.MatchAnswerValue(MatchAnswer(matches.map(Int::toLong)))
        is Answer.Order -> TapAnswer.OrderAnswerValue(OrderAnswer(order.map(Int::toLong)))
        is Answer.Numeric, is Answer.Text -> null
    }

private fun choice(answer: ChoiceAnswer) = TapAnswer.ChoiceAnswerValue(answer)
