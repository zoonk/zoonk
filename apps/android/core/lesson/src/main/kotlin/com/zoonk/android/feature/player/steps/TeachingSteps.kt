package com.zoonk.android.feature.player.steps

import android.content.res.Configuration
import android.text.InputType
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.adaptive.allVerticalHingeBounds
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.InterceptPlatformTextInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.PlatformTextInputInterceptor
import androidx.compose.ui.platform.PlatformTextInputMethodRequest
import androidx.compose.ui.platform.PlatformTextInputSession
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.audio.SpeakCue
import com.zoonk.android.feature.audio.VoiceAnswerButton
import com.zoonk.android.feature.audio.VoiceAnswerLimit
import com.zoonk.android.feature.audio.VoiceAnswerModel
import com.zoonk.android.feature.audio.checkNote
import com.zoonk.android.feature.audio.recordNote
import com.zoonk.android.feature.audio.voiceAnswerModel
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.engine.SpokenMode
import com.zoonk.android.feature.player.engine.isExploredPictureLost
import com.zoonk.android.feature.player.engine.isNumberAnswer
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.engine.spokenMode
import com.zoonk.android.feature.player.language.LanguageStepView
import com.zoonk.android.feature.player.language.LessonLanguage
import com.zoonk.android.feature.player.model.CheckOption
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SpokenAnswerStepContent
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.questions.ChoiceRows
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.feature.questions.spokenItemLine
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LessonSummaryIdeas
import com.zoonk.android.ui.components.MissingPicture
import com.zoonk.android.ui.components.NumberedLine
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PendingPicture
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.PictureShape
import com.zoonk.android.ui.components.PrivatePicture
import com.zoonk.android.ui.components.StackedCornerClearance
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.submitOnEnter
import com.zoonk.android.ui.richtext.MathText
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.richtext.plainText
import com.zoonk.android.ui.richtext.readWholeCodeFence
import com.zoonk.android.ui.richtext.rememberMathWords
import com.zoonk.android.ui.richtext.typesetMath
import com.zoonk.android.ui.scaffold.passageBeside
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType

private const val MAX_TYPED_ANSWER_LENGTH = 1000

@Composable
internal fun ReadScene(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(20.dp), content = content)
}

@Composable
internal fun QuestionScene(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(QUESTION_SPACING), content = content)
}

internal val QUESTION_SPACING = 16.dp

private val BUDDY_FACE = 24.dp

private val QUESTION_PART_SPACING = 12.dp

private val MIN_YIELDED_PICTURE = 140.dp

/** The layout id of the screen part that takes the height the lesson screen's other parts leave in view. */
object FillsView

/**
 * A screen's parts, [spacing] apart, in a column as tall as its minimum height at least: the part with the [FillsView]
 * id stretches over the height the other parts leave, never shorter than its own content. An empty part takes no gap,
 * so a page whose screen draws nothing on it starts level with the page beside it.
 */
@Composable
fun FillingColumn(
    modifier: Modifier,
    spacing: Dp,
    content: @Composable () -> Unit,
) {
    Layout(content, modifier) { measurables, constraints ->
        val gap = spacing.roundToPx()
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val filling = measurables.indexOfFirst { it.layoutId == FillsView }
        val others = measurables.mapIndexed { index, part -> if (index == filling) null else part.measure(loose) }
        val gaps = gap * (others.count { it == null || it.height > 0 } - 1).coerceAtLeast(0)
        val left = (constraints.minHeight - gaps - others.sumOf { it?.height ?: 0 }).coerceAtLeast(0)
        val parts = others.mapIndexed { index, part -> part ?: measurables[index].measure(loose.copy(minHeight = left)) }

        layout(
            constraints.constrainWidth(parts.maxOfOrNull { it.width } ?: 0),
            constraints.constrainHeight(parts.sumOf { it.height } + gaps),
        ) {
            var y = 0
            parts.forEach {
                it.placeRelative(0, y)
                if (it.height > 0) y += it.height + gap
            }
        }
    }
}

/**
 * How a language step's match board hands Explain the pairs the learner first confused: only the board saw
 * its wrong tries. The screen that draws both holds them ([rememberBoardMisses]).
 */
val LocalBoardMisses = compositionLocalOf<MutableState<(@Composable () -> Unit)?>?> { null }

/** A screen's [LocalBoardMisses], empty again for each new [screen]. */
@Composable
fun rememberBoardMisses(screen: Any): MutableState<(@Composable () -> Unit)?> = remember(screen) { mutableStateOf(null) }

private val REPLY_VERDICT_ROOM = 160.dp

/** The first of a thread's earlier lines shown: the oldest leave, whole, until the rest fit [room]. */
private fun firstThatFits(
    heights: List<Int>,
    room: Int,
): Int {
    var left = room
    var first = heights.size
    while (first > 0 && heights[first - 1] <= left) {
        first--
        left -= heights[first]
    }
    return first
}

@Composable
internal fun rememberLinesFit(): LinesFit {
    val room = with(LocalDensity.current) { (REPLY_VERDICT_ROOM * fontScale).roundToPx() }
    return remember(room) { LinesFit(room) }
}

/**
 * Fit once while editing and hold through the check and back: Try again keeps the editing fit while the verdict leaves,
 * and only a view that grows past it fits again. A restored verdict already occupies its share of the view.
 */
internal class LinesFit(
    private val verdictRoom: Int,
) {
    private var first = -1
    private var height = -1
    private var atRest = false

    fun firstShown(
        atRest: Boolean,
        height: Int,
        occupied: Int,
        heights: List<Int>,
    ): Int {
        val grewAtRest = atRest && this.atRest && height > this.height
        val resizedWhileChecked = !atRest && !this.atRest && height != this.height
        if (first < 0 || grewAtRest || resizedWhileChecked) {
            this.height = height
            this.atRest = atRest
            val room = height - occupied - if (atRest) verdictRoom else 0
            first = firstThatFits(heights, room)
        } else {
            this.atRest = atRest
        }
        return first
    }
}

/**
 * A word bank's screen. In one narrow column the bank sits at the bottom of the view, just above the
 * actions, so it stays under the learner's thumb while the answer grows; once the screen outgrows the
 * view, the bank follows its content. A wide window without a hinge keeps it under the answer.
 */
@Composable
internal fun WordBankScene(
    checked: Boolean,
    history: (@Composable () -> Unit)? = null,
    atRest: Boolean = !checked,
    question: @Composable ColumnScope.() -> Unit,
    bank: @Composable () -> Unit,
) {
    val window = windowAdaptiveInfo()
    val wide =
        window.windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND) &&
            window.windowPosture.allVerticalHingeBounds.isEmpty()

    val fit = rememberLinesFit()
    val modifier = Modifier.fillMaxWidth().then(if (wide && history == null) Modifier else Modifier.layoutId(FillsView))
    Layout(
        contents =
            listOf(
                { history?.invoke() },
                { QuestionScene(question) },
                { Box(Modifier.padding(top = QUESTION_SPACING, bottom = 8.dp)) { bank() } },
            ),
        modifier = modifier,
    ) { (historyParts, questionPart, bankPart), constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val lines = historyParts.map { it.measure(loose) }
        val answer = questionPart.single().measure(loose)
        val tiles = bankPart.single().measure(loose)
        val shown = lines.drop(fit.firstShown(atRest, constraints.minHeight, answer.height + tiles.height, lines.map { it.height }))
        val aboveBank = shown.sumOf { it.height } + answer.height
        val combined = aboveBank + tiles.height
        val fits = wide || !checked || constraints.minHeight == 0 || combined <= constraints.minHeight
        val height = constraints.constrainHeight(if (fits) combined else aboveBank)
        layout(constraints.constrainWidth(maxOf(answer.width, tiles.width)), height) {
            var y = 0
            shown.forEach { line ->
                line.placeRelative(0, y)
                y += line.height
            }
            answer.placeRelative(0, y)
            if (fits) tiles.placeRelative(0, if (wide) aboveBank else height - tiles.height)
        }
    }
}

@Composable
private fun BodyText(text: String) {
    RichText(text = text, style = MaterialTheme.zoonkType.lessonText)
}

@Composable
internal fun FactHookView(
    step: LessonStep,
    content: StepContent.Fact,
    part: StepPart,
    marking: LessonMarking?,
) {
    ReadScene {
        if (part.showsTurn) StepPicture(step, PictureFrame.Hero)
        if (part.showsScreen) BodyText(content.content.text)
        if (part.showsTurn) LessonStepVisual(content.content.visual)
        if (part.showsScreen) marking?.map?.let { OpeningMap(it) }
    }
}

@Composable
internal fun GuessHookView(
    step: LessonStep,
    content: StepContent.Guess,
    answer: LessonAnswer?,
    result: StepResult?,
    locked: Boolean,
    actions: StepActions,
    part: StepPart,
    marking: LessonMarking?,
    lastMoveId: String?,
) {
    val guess = content.content
    val selected = (answer as? LessonAnswer.Hook)?.optionId

    HookScene(
        // Only a drawn picture gives up height: the placeholder and a picture's description need theirs.
        viewHeight = LocalStepViewHeight.current.takeIf { step.image != null },
        chip = {
            if (part.showsScreen) {
                Column(verticalArrangement = Arrangement.spacedBy(QUESTION_SPACING)) {
                    if (marking != null) IdeaStrip(marking.map, step.marks)
                    if (step.decision == null) Eyebrow(stringResource(R.string.player_guess_chip), icon = R.drawable.ic_casino)
                }
            }
        },
        picture = { if (part.showsScreen) StepPicture(step, PictureFrame.Question) },
        // On a spread the question heads the learner's page, right over the answers it asks for.
        question = {
            Column(verticalArrangement = Arrangement.spacedBy(QUESTION_PART_SPACING)) {
                if (part.showsScreen) {
                    ContextText(guess.context)
                    LessonStepVisual(guess.visual, compact = true)
                }
                if (part.showsTurn) QuestionText(guess.question)
            }
        },
        options = {
            if (part.showsTurn) {
                ChoiceOptions(
                    options = guess.options.map { ChoiceOption(it.id, it.text, it.isCorrect) },
                    selectedId = selected,
                    isChecked = result?.checked == true,
                    pickedCorrect = result?.isCorrect,
                    isGuess = true,
                    locked = locked,
                    onSelect = { id -> actions.select(id?.let(LessonAnswer::Hook)) },
                    optionContent = lastMoveContent(lastMoveId),
                )
            }
        },
    )
}

/**
 * On a way back, the option the learner picked last time carries "Last time" after its words, muted and smaller
 * (main's `LastMoveMark` in the option's tag), so they can try another.
 */
internal fun lastMoveContent(lastMoveId: String?): (@Composable (ChoiceOption) -> Unit)? =
    lastMoveId?.let { id ->
        { option ->
            when {
                option.id != id -> {
                    ItemLine(option.text)
                }

                // Code keeps its shape, so the tag goes under it, at its end.
                readWholeCodeFence(option.text) != null -> {
                    Column(horizontalAlignment = Alignment.End) {
                        ItemLine(option.text)
                        Text(
                            stringResource(R.string.situation_last_time),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }

                else -> {
                    LastMoveLine(option.text)
                }
            }
        }
    }

@Composable
private fun LastMoveLine(text: String) {
    val words = itemLine(text)
    val mark = stringResource(R.string.situation_last_time)
    val tag =
        SpanStyle(
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            fontSize = MaterialTheme.typography.bodyMedium.fontSize,
            fontWeight = FontWeight.Normal,
        )
    val tagged =
        remember(words, mark, tag) {
            // An en space keeps main's gap before the tag, and the tag's own words stay on one line.
            val line =
                buildAnnotatedString {
                    append(words.text)
                    append("\u2002")
                    withStyle(tag) { append(mark.replace(' ', '\u00A0')) }
                }
            SpokenText(line, words.spoken?.let { "$it $mark" })
        }
    RichTextLine(tagged, Modifier, LocalTextStyle.current)
}

/**
 * The hook's picture comes first. In one column of [viewHeight] it gives the question and its options
 * the height they need, down to [MIN_YIELDED_PICTURE]; when even that doesn't leave them room, the
 * column scrolls.
 */
@Composable
private fun HookScene(
    viewHeight: Dp?,
    chip: @Composable () -> Unit,
    picture: @Composable () -> Unit,
    question: @Composable () -> Unit,
    options: @Composable () -> Unit,
) {
    Layout(listOf(chip, picture, question, options), Modifier.fillMaxWidth()) { slots, constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val partGap = QUESTION_PART_SPACING.roundToPx()
        val sceneGap = QUESTION_SPACING.roundToPx()
        val (chips, pictures, questions, optionList) = slots
        val (chipParts, questionParts, optionParts) = listOf(chips, questions, optionList).map { part -> part.map { it.measure(loose) } }
        val others =
            chipParts.sumOf { it.height } + questionParts.sumOf { it.height } + optionParts.sumOf { it.height } + partGap * 2 + sceneGap
        val pictureRoom = viewHeight?.let { (it.roundToPx() - others).coerceAtLeast(MIN_YIELDED_PICTURE.roundToPx()) }
        val pictureParts = pictures.map { it.measure(if (pictureRoom == null) loose else loose.copy(maxHeight = pictureRoom)) }
        val rows =
            listOf(chipParts to partGap, pictureParts to sceneGap, questionParts to partGap, optionParts to 0)
                .filter { (parts, _) -> parts.any { it.height > 0 } }
        val height = rows.sumOf { (parts, _) -> parts.sumOf { it.height } } + rows.dropLast(1).sumOf { (_, gap) -> gap }

        layout(constraints.maxWidth, height) {
            var y = 0
            rows.forEach { (parts, gap) ->
                parts.forEach { part ->
                    part.placeRelative(0, y)
                    y += part.height
                }
                y += gap
            }
        }
    }
}

@Composable
internal fun ExplanationView(
    step: LessonStep,
    content: StepContent.Explanation,
    actions: StepActions,
    navigator: AppNavigator,
    part: StepPart,
    marking: LessonMarking?,
) {
    val explanation = content.content

    ReadScene {
        if (part.showsScreen && marking != null) IdeaStrip(marking.map, step.marks)
        val presentation = LocalLessonForms.current
        val forms = presentation?.forStep(step.id)
        val showPicture = presentation?.suppressesPicture(step.id) != true
        if (part.showsTurn && showPicture && forms == null) StepPicture(step, PictureFrame.Hero)
        val tip = explanation.tip
        if (part.showsScreen && tip != null) {
            Column {
                explanation.title?.let { TeachingTitle(it, Modifier.padding(bottom = 4.dp)) }
                GrammarTipSteps(tip.language, tip.steps)
            }
        } else if (part.showsScreen) {
            TeachingText(
                explanation.title,
                explanation.text,
                step.marks.takeIf { marking != null },
                marksTerms =
                    marking != null,
            )
        }
        if (part.showsTurn) {
            LessonFormView(forms, step.id, actions.cantListen, navigator) {
                if (showPicture && forms != null) StepPicture(step, PictureFrame.Hero)
                LessonStepVisual(explanation.visual)
                content.explore?.takeUnless { step.isExploredPictureLost }?.let {
                    ExploredActivityCanvas(
                        it,
                        actions.cantListen,
                        step.id,
                        navigator,
                    )
                }
            }
        }
        explanation.exampleLineSlot?.takeIf { part.showsScreen }?.let { slot ->
            key(step.id) { ExampleLine(everyday = slot.line, own = actions.exampleLine(step.id)) }
        }
        if (part.showsScreen && marking != null) DidntGetItButton()
    }
}

@Composable
private fun DidntGetItButton() {
    val simpler = LocalAskSimpler.current ?: return
    GhostAction(
        label = stringResource(R.string.player_didnt_get_it),
        onClick = simpler.ask,
        underline = true,
        leading = simpler.look?.let { look -> { Buddy(look, Modifier.size(BUDDY_FACE), crop = BuddyCrop.Face) } },
    )
}

/**
 * Main's `ExampleLine`: the learner's own example when it's ready as the screen shows, otherwise the everyday one every
 * learner reads, which then stays: a sentence never changes under someone reading it.
 */
@Composable
private fun ExampleLine(
    everyday: String?,
    own: Resource<String>?,
) {
    val showsOwn = remember { everyday == null || own?.state?.value?.value != null }
    val text = (if (showsOwn) own?.collectShown()?.value?.value else everyday) ?: return
    val style = MaterialTheme.zoonkType.context

    Row(
        Modifier.height(IntrinsicSize.Min).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        VerticalDivider(Modifier.fillMaxHeight().padding(end = 4.dp), thickness = 2.dp)
        Icon(
            painter = painterResource(if (showsOwn) R.drawable.ic_person else R.drawable.ic_lightbulb),
            contentDescription = stringResource(if (showsOwn) R.string.player_your_example else R.string.player_everyday_example),
            modifier = with(LocalDensity.current) { Modifier.height(style.lineHeight.toDp()).width(style.fontSize.toDp()) },
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        RichInlineText(text = text, modifier = Modifier.weight(1f), style = style)
    }
}

@Composable
internal fun WorkedExampleView(
    step: LessonStep,
    content: StepContent.WorkedExample,
    revealed: Int,
    part: StepPart,
    marking: LessonMarking?,
) {
    val worked = content.content
    val marksTerms = marking != null
    val steps = worked.steps.take(revealed)
    val isDone = revealed >= worked.steps.size
    val newest = remember { BringIntoViewRequester() }
    var shown by rememberSaveable(step.id) { mutableIntStateOf(revealed) }

    LaunchedEffect(revealed) {
        if (revealed > shown) newest.bringIntoView()
        shown = revealed
    }

    // On a spread, the problem with its picture or chart is the screen, and its steps unfold on the learner's page,
    // above the button that shows the next one.
    ReadScene {
        if (part.showsScreen) {
            if (marking != null) IdeaStrip(marking.map, step.marks)
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Eyebrow(stringResource(R.string.player_worked_example), icon = R.drawable.ic_format_list_numbered)
                worked.title?.let { QuestionText(it) }
            }
            TeachingText(
                title = null,
                text = worked.problem,
                marks =
                    step.marks.takeIf {
                        marking != null
                    },
                marksTerms = marksTerms,
                textStyle =
                    MaterialTheme.zoonkType.lessonText.copy(
                        fontWeight = FontWeight.SemiBold,
                    ),
            )
            StepPicture(step, PictureFrame.Inline)
            LessonStepVisual(worked.visual)
        }
        if (part.showsTurn) {
            val stepsLabel = stringResource(R.string.player_worked_example_steps)
            val words = rememberMathWords()
            val arrived = steps.lastOrNull()?.takeIf { revealed > 1 }
            Box {
                // Main's polite list reads out each line as it's revealed; a live region on the list would reread every line.
                ActivityAnnouncement(
                    arrived
                        ?.let { line -> listOfNotNull(plainText(line.text, words), line.math?.let { typesetMath(it, words).spoken }) }
                        .orEmpty()
                        .joinToString(" "),
                )
                Column(
                    modifier = Modifier.semantics { contentDescription = stepsLabel },
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    steps.forEachIndexed { index, line ->
                        NumberedLine(
                            index + 1,
                            Modifier.then(if (index == steps.lastIndex && !isDone) Modifier.bringIntoViewRequester(newest) else Modifier),
                        ) {
                            RichText(text = line.text, style = MaterialTheme.zoonkType.lessonText, marksTerms = marksTerms)
                            line.math?.let { MathText(it) }
                        }
                    }
                }
            }

            if (isDone) {
                OutlinedCard(Modifier.bringIntoViewRequester(newest)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = stringResource(R.string.player_worked_example_result),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.titleSmall,
                        )
                        RichText(text = worked.result, style = MaterialTheme.zoonkType.lessonText, marksTerms = marksTerms)
                    }
                }
            }
            if (marking != null) DidntGetItButton()
        }
    }
}

@Composable
internal fun CheckView(
    content: StepContent.Check,
    answer: LessonAnswer?,
    result: StepResult?,
    locked: Boolean,
    screen: LessonScreen,
    actions: StepActions,
    part: StepPart,
    marking: LessonMarking?,
) {
    val check = content.content

    QuestionScene {
        if (part.showsScreen && marking != null) screen.step?.let { IdeaStrip(marking.map, it.marks) }
        if (part.showsScreen) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                screen.step?.let { StepPicture(it, PictureFrame.Question) }
                ContextText(check.context)
                LessonStepVisual(check.visual, compact = true)
            }
        }

        if (part.showsTurn) {
            // On a spread the question heads the learner's page, right over the answers it asks for.
            QuestionText(check.question)
            val pictured = screen.step?.takeIf { check.options.any { it.picture != null } }
            // A picture's name lands on it at the check and wraps there, as main's does, in main's two columns. Only a
            // learner's larger text makes one column, when a name wouldn't fit, measured from the start so the check keeps it.
            val optionName: (@Composable (ChoiceOption) -> Unit)? =
                if (pictured != null) {
                    { PictureOptionName(it.text) }
                } else {
                    null
                }
            val largeText = LocalDensity.current.fontScale > 1f
            var overflows by remember(pictured?.id) { mutableStateOf(false) }
            val crowded = largeText && overflows
            ChoiceOptions(
                options = check.options.map { ChoiceOption(it.id, it.text, it.isCorrect) },
                selectedId = (answer as? LessonAnswer.Check)?.optionId,
                isChecked = result?.checked == true,
                pickedCorrect = result?.isCorrect,
                isGuess = false,
                locked = locked,
                onSelect = { id -> actions.select(id?.let(LessonAnswer::Check)) },
                columns = if (pictured != null && !crowded) 2 else 1,
                stacked = pictured != null,
                optionReadingContent = optionName,
                onReadingOverflow = { overflows = true },
                optionContent =
                    if (pictured != null) {
                        { option ->
                            PictureOption(
                                pictured,
                                check.options.first { it.id == option.id },
                                name = optionName?.takeIf { result != null }?.let { name -> { name(option) } },
                            ) { overflows = true }
                        }
                    } else {
                        null
                    },
            )
        }
    }
}

@Composable
internal fun SummaryView(content: StepContent.Summary) {
    val ideas = content.content.ideas

    ReadScene {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            StepTitle(text = stringResource(R.string.player_summary))
            Text(
                text = pluralStringResource(R.plurals.player_summary_ideas, ideas.size, count(ideas.size)),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
        LessonSummaryIdeas(ideas.map { it.text })
    }
}

@Composable
internal fun TypedAnswerView(
    step: LessonStep,
    content: StepContent.TypedAnswer,
    answer: LessonAnswer?,
    state: LessonPlayerState,
    actions: StepActions,
    part: StepPart,
    marking: LessonMarking?,
    language: LessonLanguage,
) {
    val typed = content.content
    val isNumber = isNumberAnswer(typed.acceptedAnswers)
    val inOwnWords = !isNumber && typed.acceptedAnswers.isNullOrEmpty()
    val text = (answer as? LessonAnswer.Typed)?.text.orEmpty()

    QuestionScene {
        if (part.showsScreen && marking != null) IdeaStrip(marking.map, step.marks)
        if (part.showsScreen) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (inOwnWords) Eyebrow(stringResource(R.string.player_in_your_own_words), icon = R.drawable.ic_edit)
                ContextText(typed.context)
                LessonStepVisual(typed.visual, compact = true)
                if (!passageBeside()) QuestionText(typed.question)
            }
        }

        if (part.showsTurn && passageBeside()) QuestionText(typed.question)
        val sample = state.results[step.id]?.takeIf { !it.checked && it.answerText == null }?.correctAnswer
        if (part.showsTurn && sample != null) {
            if (sample.length > StepResult.BAR_ANSWER_LENGTH) RichText(text = sample, style = MaterialTheme.zoonkType.lessonText)
        } else if (part.showsTurn) {
            AnswerField(
                spokenItemLine(remember(typed.question) { splitQuestionData(typed.question).second }),
                text,
                { actions.select(it?.let(LessonAnswer::Typed)) },
                state,
                actions,
                isNumber,
                writingLanguage = language.languages.target.takeIf { language.languages.isLanguageLesson },
            )
        }
    }
}

/**
 * Main's spoken screen: said into L8's recorder, or built from the heard sentence when the learner can't talk today and the step
 * has its listening exercise; both are graded by the server. One that can be neither has no answer here: the lesson leaves it out,
 * and practice keeps only "I can talk now". An answered screen shows its saved answer as given.
 */
@Composable
internal fun SpokenAnswerView(
    step: LessonStep,
    content: StepContent.SpokenAnswer,
    answer: LessonAnswer?,
    state: LessonPlayerState,
    actions: StepActions,
    navigator: AppNavigator,
    language: LessonLanguage,
    part: StepPart,
) {
    val spoken = content.content
    val locked = state.phase != LessonPhase.Playing
    val voice = spokenVoice(step, actions)
    val mode = state.spokenMode(step, actions.cantTalk, actions.cantListen)
    val switchTo = { cantTalk: Boolean ->
        actions.select(null)
        voice.clearTake()
        actions.setCantTalk(cantTalk)
    }
    val listening = state.shownStep(step, actions.cantTalk, actions.cantListen).content as? StepContent.Language

    if (listening != null) {
        LanguageStepView(
            listening,
            answer,
            state.results[step.id] ?: state.missedTry,
            locked,
            language,
            actions,
            part,
            spokenFallback = true,
        )
        return
    }

    QuestionScene {
        if (part.showsScreen) {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                TargetText(spoken)
                if (mode == SpokenMode.Speak && (!locked || state.phase == LessonPhase.Checking)) {
                    SpeakCue(voice.recorder, checking = voice.checking || state.phase == LessonPhase.Checking)
                }
            }
        }

        if (part.showsTurn) {
            when (mode) {
                SpokenMode.Typed -> {
                    AnswerField(spoken.targetText, (answer as? LessonAnswer.Spoken)?.text.orEmpty(), {}, state, actions, readOnly = true)
                }

                SpokenMode.Speak -> {
                    if (!locked || state.phase == LessonPhase.Checking) VoiceAnswerLimit(voice, navigator)
                    StepWayOut(
                        R.drawable.ic_mic_off,
                        stringResource(R.string.player_cant_talk_now),
                        leadsTo = stringResource(R.string.player_listen).takeIf { content.listening != null && !actions.cantListen },
                        hidden = locked,
                    ) { switchTo(true) }
                }

                SpokenMode.Listen, null -> {
                    if (!locked) StepWayOut(R.drawable.ic_mic, stringResource(R.string.player_can_talk_now)) { switchTo(false) }
                }
            }
        }
    }
}

/** The spoken screen's take, shared by its line here and its Record in the lesson's bottom bar. */
@Composable
private fun spokenVoice(
    step: LessonStep,
    actions: StepActions,
): VoiceAnswerModel = voiceAnswerModel("spoken:${step.id}") { recording -> actions.gradeSpoken(step.id, recording) }

/** A spoken screen's Record and Stop, the bar's main action while the learner answers out loud; otherwise the bar keeps its Check. */
@Composable
fun SpokenRecordAction(
    step: LessonStep,
    actions: StepActions,
    modifier: Modifier = Modifier,
) {
    val voice = spokenVoice(step, actions)
    VoiceAnswerButton(voice, modifier, onRecordTap = actions::engage)
}

fun offersDontKnow(
    screen: LessonScreen,
    state: LessonPlayerState,
): Boolean {
    val typed = (screen.step?.content as? StepContent.TypedAnswer)?.content ?: return false
    return state.phase == LessonPhase.Playing && !isNumberAnswer(typed.acceptedAnswers)
}

/**
 * The lesson bar's note while the learner answers: on a spoken screen, the line over [SpokenRecordAction]; on any other, a check
 * that failed or is taking long. Null once the answer is checked.
 */
@Composable
fun lessonBarNote(
    step: LessonStep?,
    state: LessonPlayerState,
    actions: StepActions,
): (@Composable () -> Unit)? {
    val answering = state.phase == LessonPhase.Playing || state.phase == LessonPhase.Checking
    if (step == null || !answering) return null
    if (step.content is StepContent.SpokenAnswer) {
        val note = recordNote(spokenVoice(step, actions))
        if (recordsInBar(step, state, actions)) return note
    }
    // A check that names its own problem (no words heard, a limit) says it where the learner answers.
    return checkNote(checking = state.phase == LessonPhase.Checking, failed = state.checkFailed && state.checkIssue == null)
}

/** Whether [SpokenRecordAction] takes the bar's main action on this screen now: while it's answered out loud. */
fun recordsInBar(
    step: LessonStep?,
    state: LessonPlayerState,
    actions: StepActions,
): Boolean =
    step?.content is StepContent.SpokenAnswer &&
        state.spokenMode(step, actions.cantTalk, actions.cantListen) == SpokenMode.Speak

@Composable
private fun TargetText(spoken: SpokenAnswerStepContent) {
    val translation = spoken.translation?.takeIf { it.isNotBlank() && it.trim() != spoken.targetText.trim() }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = spoken.targetText,
            modifier = Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineSmall.copy(localeList = LocaleList(spoken.language)),
        )
        listOfNotNull(spoken.romanization, translation).forEach {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

/**
 * A number's single line already turns Enter into Done, so only a written answer catches Enter
 * itself. Compose closes the keyboard once the field turns read-only for the check.
 */
@Composable
private fun AnswerField(
    question: String,
    text: String,
    onChange: (String?) -> Unit,
    state: LessonPlayerState,
    actions: StepActions,
    isNumber: Boolean = false,
    readOnly: Boolean = state.phase != LessonPhase.Playing,
    writingLanguage: String? = null,
) {
    val placeholder = stringResource(if (isNumber) R.string.player_your_answer else R.string.player_write_your_answer)
    val wide = windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND)
    val answerStyle = if (wide) MaterialTheme.zoonkType.wideAnswer else MaterialTheme.typography.bodyLarge
    val field = rememberTextFieldState(text)
    field.ObserveEdits { onChange(it.takeIf(String::isNotEmpty)) }
    // An edit's observer runs a dispatch later, so the answer goes to the player again as the key is pressed.
    val submit = {
        onChange(field.text.toString().takeIf(String::isNotEmpty))
        actions.runPrimary()
    }
    val typedEnter = remember { TypedEnter() }
    LaunchedEffect(typedEnter.pressed) {
        if (typedEnter.pressed) {
            typedEnter.pressed = false
            submit()
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        InterceptPlatformTextInput(if (writingLanguage != null) WithoutAutoCorrect else PassThrough) {
            OutlinedTextField(
                state = field,
                maxLength = MAX_TYPED_ANSWER_LENGTH,
                modifier =
                    (
                        if (isNumber) {
                            Modifier.widthIn(
                                min = 192.dp,
                            )
                        } else {
                            Modifier.fillMaxWidth().then(typedEnter.keys).submitOnEnter(field, submit)
                        }
                    ).semantics { contentDescription = question.ifBlank { placeholder } },
                inputTransformation = if (isNumber) null else typedEnter.transformation,
                readOnly = readOnly,
                placeholder = { Text(placeholder) },
                lineLimits = if (isNumber) TextFieldLineLimits.SingleLine else TextFieldLineLimits.MultiLine(minHeightInLines = 3),
                keyboardOptions =
                    KeyboardOptions(
                        capitalization = if (isNumber) KeyboardCapitalization.Unspecified else KeyboardCapitalization.Sentences,
                        keyboardType = if (isNumber) KeyboardType.DecimalSigned else KeyboardType.Unspecified,
                        imeAction = ImeAction.Done,
                        autoCorrectEnabled = if (writingLanguage != null) false else null,
                        // A keyboard the learner has in this language opens in it.
                        hintLocales = writingLanguage?.let(::LocaleList),
                    ),
                onKeyboardAction = { performDefault ->
                    submit()
                    performDefault()
                },
                textStyle = answerStyle.let { if (isNumber) it.withTabularFigures() else it },
                minHeight = NUMBER_ANSWER_HEIGHT,
            )
        }
        if (!readOnly) AnswerHint(state, isNumber)
    }
}

/**
 * Enter some keyboards type as a line break, in the text or as a key while a word is still composing, which
 * [submitOnEnter] lets through so Japanese and Korean keyboards can confirm a word. A lone line break is Enter, as
 * on iOS; a paste keeps its lines and Shift+Enter its line break.
 */
@Stable
private class TypedEnter {
    var pressed by mutableStateOf(false)
    private var shiftEnter = false

    val keys =
        Modifier.onPreviewKeyEvent { event ->
            if (event.type == KeyEventType.KeyDown) shiftEnter = event.isShiftPressed && event.key == Key.Enter
            false
        }

    val transformation =
        InputTransformation {
            if (shiftEnter || changes.changeCount != 1) return@InputTransformation
            val range = changes.getRange(0)
            if (asCharSequence().subSequence(range.min, range.max).toString() == "\n") {
                revertAllChanges()
                pressed = true
            }
        }
}

private val PassThrough =
    object : PlatformTextInputInterceptor {
        override suspend fun interceptStartInputMethod(
            request: PlatformTextInputMethodRequest,
            nextHandler: PlatformTextInputSession,
        ): Nothing = nextHandler.startInputMethod(request)
    }

/**
 * A keyboard in another language than the answer's rewrites right words. Gboard corrects a multi-line field even
 * without `TYPE_TEXT_FLAG_AUTO_CORRECT`, but not a browser's field without it, where it still suggests words.
 */
private val WithoutAutoCorrect =
    object : PlatformTextInputInterceptor {
        override suspend fun interceptStartInputMethod(
            request: PlatformTextInputMethodRequest,
            nextHandler: PlatformTextInputSession,
        ): Nothing =
            nextHandler.startInputMethod { attributes ->
                request.createInputConnection(attributes).also {
                    attributes.inputType =
                        (attributes.inputType and InputType.TYPE_MASK_VARIATION.inv()) or InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT
                }
            }
    }

@Composable
private fun AnswerHint(
    state: LessonPlayerState,
    isNumber: Boolean,
) {
    val hasKeyboard = LocalConfiguration.current.keyboard != Configuration.KEYBOARD_NOKEYS
    if (isNumber || state.phase != LessonPhase.Playing || !hasKeyboard) return

    Text(
        text = stringResource(R.string.player_enter_hint),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
    )
}

/** Main's ghost actions line their icon up with the column's text. */
@Composable
internal fun GhostAction(
    icon: Int,
    label: String,
    onClick: () -> Unit,
) {
    GhostAction(label, onClick) { Icon(painterResource(icon), contentDescription = null) }
}

@Composable
internal fun GhostAction(
    label: String,
    onClick: () -> Unit,
    underline: Boolean = false,
    leading: (@Composable () -> Unit)?,
) {
    TextButton(
        onClick = onClick,
        edge = ButtonEdge.Start,
    ) {
        leading?.let { Box(Modifier.padding(end = 8.dp)) { it() } }
        Text(label, textDecoration = if (underline) TextDecoration.Underline else null)
    }
}

/** A screen's way around what it asks ("I can't talk now", "I can't listen now"), as main's `StepWayOut`. */
@Composable
internal fun StepWayOut(
    icon: Int,
    label: String,
    leadsTo: String? = null,
    enabled: Boolean = true,
    hidden: Boolean = false,
    onClick: () -> Unit,
) {
    if (hidden && isLargeText()) return

    val click = onClick
    // TalkBack reads where the tap leads ("double-tap to listen"), as main's label does.
    val says =
        leadsTo?.let { destination ->
            Modifier.semantics {
                onClick(destination) {
                    click()
                    true
                }
            }
        } ?: Modifier
    OutlinedButton(
        onClick = onClick,
        modifier = if (hidden) Modifier.reservesRoom() else says,
        enabled = enabled && !hidden,
        size = ButtonSize.Large,
        leadingIcon = { ButtonIcon(icon) },
    ) {
        Text(label)
    }
}

val LocalVisibleAnswer = compositionLocalOf<MutableState<String?>?> { null }

data class ChoiceOption(
    val id: String,
    val text: String,
    val isCorrect: Boolean,
)

/**
 * Options picked by a tap or a number key; tapping a pick again clears it. Once checked, every option
 * stays where it was, the right one and a wrong pick marked. [columns] lays them out as a grid, as picture options are, each a [stacked] card whose number
 * and mark take its picture's top corners, since a picture has no line of words to sit on.
 */
@Composable
fun ChoiceOptions(
    options: List<ChoiceOption>,
    selectedId: String?,
    isChecked: Boolean,
    isGuess: Boolean,
    locked: Boolean,
    onSelect: (String?) -> Unit,
    pickedCorrect: Boolean? = null,
    columns: Int = 1,
    stacked: Boolean = false,
    label: String = stringResource(R.string.player_answer_options),
    optionReadingContent: (@Composable (ChoiceOption) -> Unit)? = null,
    onReadingOverflow: (() -> Unit)? = null,
    optionContent: (@Composable (ChoiceOption) -> Unit)? = null,
) {
    val shown =
        options.mapIndexed { index, option ->
            val picked = selectedId == option.id
            val result =
                when {
                    !isChecked -> null
                    picked && (pickedCorrect ?: option.isCorrect) -> AnswerResult.Right
                    !picked && pickedCorrect != true && option.isCorrect -> AnswerResult.Right
                    !picked -> null
                    isGuess -> AnswerResult.Guess
                    else -> AnswerResult.Wrong
                }
            ShownOption(index + 1, option, picked, result)
        }

    val visibleAnswer = LocalVisibleAnswer.current

    fun optionModifier(item: ShownOption): Modifier {
        if (visibleAnswer == null || item.result != AnswerResult.Right || stacked) return Modifier
        return Modifier.onGloballyPositioned { row ->
            val visible = row.boundsInWindow()
            visibleAnswer.value = item.option.text.takeIf { visible.height >= row.size.height && visible.width >= row.size.width }
        }
    }

    if (optionContent == null) {
        ChoiceRows(
            options = options.map { it.text },
            picked = shown.indices.filter { shown[it].picked },
            enabled = !locked && !isChecked,
            guessed = isGuess,
            label = label,
            result = { shown[it].result },
            optionModifier = { optionModifier(shown[it]) },
            onPick = { index -> onSelect(shown[index].takeUnless { it.picked }?.option?.id) },
        )
        return
    }

    AnswerOptionGroup(Modifier.semantics { contentDescription = label }, stacked = stacked) {
        shown.chunked(columns).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { item ->
                    AnswerOption(
                        marker = item.marker,
                        picked = item.picked,
                        result = item.result,
                        modifier = Modifier.weight(1f).then(optionModifier(item)),
                        enabled = !locked && !isChecked,
                        stacked = stacked,
                        guessed = isGuess,
                        readingContent = optionReadingContent?.let { reading -> { reading(item.option) } },
                        onReadingOverflow = onReadingOverflow,
                        onClick = { onSelect(if (item.picked) null else item.option.id) },
                    ) { optionContent(item.option) }
                }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

private data class ShownOption(
    val marker: Int,
    val option: ChoiceOption,
    val picked: Boolean,
    val result: AnswerResult?,
)

/**
 * Main's `PictureOptionContent`: the option's picture, drawn, still drawing or described where it never came, and its
 * [name] only once checked, on the picture it names, so a check changes no option's size.
 */
@Composable
private fun PictureOption(
    step: LessonStep,
    option: CheckOption,
    name: (@Composable () -> Unit)?,
    onDescriptionOverflow: () -> Unit,
) {
    val image = step.optionPictures[option.id]
    val alt = option.picture?.alt ?: option.text

    Box(Modifier.fillMaxWidth()) {
        when {
            image != null -> {
                PrivatePicture(
                    image.url,
                    image.alt,
                    image.width,
                    image.height,
                    PictureFrame.Question,
                    Modifier.fillMaxWidth(),
                    PictureShape.Square,
                )
            }

            step.imagePending -> {
                PendingPicture(PictureFrame.Question, Modifier.fillMaxWidth(), PictureShape.Square) {
                    Icon(
                        painterResource(R.drawable.ic_image),
                        contentDescription = stringResource(R.string.player_drawing_picture),
                        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        alt,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center,
                        onTextLayout = { if (it.hasVisualOverflow) onDescriptionOverflow() },
                    )
                }
            }

            else -> {
                MissingPicture(PictureFrame.Question, Modifier.fillMaxWidth(), PictureShape.Square) {
                    Text(
                        alt,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = StackedCornerClearance),
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center,
                        onTextLayout = { if (it.hasVisualOverflow) onDescriptionOverflow() },
                    )
                }
            }
        }
        name?.let {
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .padding(NAME_INSET)
                    .clip(RoundedCornerShape(ZoonkRadius.sm))
                    .background(MaterialTheme.colorScheme.surface.copy(alpha = NAME_BACKDROP))
                    .padding(horizontal = 6.dp, vertical = 4.dp),
            ) { it() }
        }
    }
}

@Composable
private fun PictureOptionName(text: String) {
    Text(
        text,
        modifier = Modifier.fillMaxWidth(),
        textAlign = TextAlign.Center,
        style = MaterialTheme.typography.labelLarge,
    )
}

private val NAME_INSET = 4.dp

private const val NAME_BACKDROP = 0.9f

/** Main's number answer, `h-12 w-48`; a written answer's three lines are taller anyway. */
private val NUMBER_ANSWER_HEIGHT = 48.dp
