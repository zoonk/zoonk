package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.askedQuestion
import com.zoonk.android.feature.activities.problem
import com.zoonk.android.feature.player.drawing.BoardProgress
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.splitQuestionData
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/** What a screen says, in order. */
internal data class ScreenWords(
    val text: String,
    /** Set where it isn't the lesson's own. */
    val language: String? = null,
    /** The app's own words around it. */
    val isApp: Boolean = false,
    /** Part of the sentence the next words end, so there's no pause after it. */
    val runsOn: Boolean = false,
)

private fun asked(question: String) = splitQuestionData(question).second

/**
 * What a screen that teaches or asks says before its answers (main's `getScreenWords`). Its picture, table and code are left for
 * the learner to open, since each says what it is.
 */
internal fun LessonPlayerState.screenWords(content: StepContent): List<ScreenWords> = parts(content).filter { it.text.isNotBlank() }

private fun words(vararg parts: String?) = parts.filterNotNull().map { ScreenWords(it) }

private fun LessonPlayerState.parts(content: StepContent): List<ScreenWords> =
    when (content) {
        is StepContent.Activity -> {
            activityWords(content)
        }

        is StepContent.Check -> {
            words(content.content.context, asked(content.content.question))
        }

        is StepContent.Explanation -> {
            explanationWords(content)
        }

        is StepContent.Fact -> {
            words(content.content.text)
        }

        is StepContent.Guess -> {
            words(asked(content.content.question))
        }

        is StepContent.Map -> {
            content.map.ideas.map { ScreenWords(it.label?.ifBlank { null } ?: it.text) }
        }

        is StepContent.SpokenAnswer -> {
            lineWords(content)
        }

        is StepContent.Summary -> {
            content.content.ideas.map { ScreenWords(it.text) }
        }

        is StepContent.TypedAnswer -> {
            words(content.content.context, asked(content.content.question))
        }

        is StepContent.WorkedExample -> {
            val example = content.content
            val first = example.steps.firstOrNull()
            words(example.title, example.problem, first?.text, first?.math?.let { "$$$it$$" })
        }

        is StepContent.Language, is StepContent.Unsupported -> {
            emptyList()
        }
    }

private fun explanationWords(explanation: StepContent.Explanation): List<ScreenWords> {
    val title = explanation.content.title

    return when (val drawn = explanation.drawn) {
        is DrawnScreen.Still -> words(title, drawn.content.text)
        is DrawnScreen.Tool -> words(title, drawn.content.text)
        is DrawnScreen.Try -> words(title, drawn.content.text, drawn.content.ask)
        is DrawnScreen.Uses -> words(title, drawn.text)
        is DrawnScreen.Watch -> words(title, drawn.content.text)
        null -> words(title, explanation.content.text)
    }
}

private fun lineWords(line: StepContent.SpokenAnswer): List<ScreenWords> {
    val spoken = line.content
    if (line.fromMemory != null) return words(spoken.translation ?: spoken.prompt)
    return listOf(ScreenWords(spoken.targetText, spoken.language)) + words(spoken.translation?.takeIf { it != spoken.targetText })
}

private fun LessonPlayerState.activityWords(activity: StepContent.Activity): List<ScreenWords> {
    val practice = activity.frame.practice
    val endings = activity.drawn?.content?.asks

    return when {
        practice != null && bridge -> {
            words(practice.bridge.title, practice.bridge.text)
        }

        // The set says each step as it comes, to a microphone that would hear this too.
        activity.frame.template == "play" -> {
            emptyList()
        }

        endings != null -> {
            val isDone = currentStep?.id in results
            val landed = BoardProgress.read(practiceWork[BoardProgress.KEY]).reopened(endings.size).landed
            val ask = if (isDone) endings.last() else endings[landed]
            val situation =
                (activity.content as? CategorizeContent)
                    ?.value
                    ?.fields
                    ?.items
                    ?.firstOrNull { it.id == ask.itemId }
            words(activity.frame.prompt.takeUnless { prompt -> endings.any { it.ask == prompt } }, situation?.text, ask.ask)
        }

        else -> {
            words(activity.problem, asked(activity.frame.askedQuestion ?: activity.frame.prompt))
        }
    }
}
