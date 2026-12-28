package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.LocalIsWatched
import com.zoonk.android.feature.activities.ShownWords
import com.zoonk.android.feature.activities.activityCanvasColor
import com.zoonk.android.feature.player.SeeAgain
import com.zoonk.android.feature.player.drawing.DrawingBoard
import com.zoonk.android.feature.player.drawing.DrawingShow
import com.zoonk.android.feature.player.drawing.DrawnPlayState
import com.zoonk.android.feature.player.drawing.DrawnResult
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.drawing.DrawnTitle
import com.zoonk.android.feature.player.drawing.LocalDrawnPlay
import com.zoonk.android.feature.player.drawing.NamedIcon
import com.zoonk.android.feature.player.engine.hasExampleLineSlot
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.save
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.spokenItemLine
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LimitNavigator
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictSaveMark
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.windowHeight
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.zoonkType

/** How much room a drawn screen's window leaves, so its whole task fits without scrolling. */
internal enum class DrawnRoom {
    Tight,
    Snug,
    Roomy,
    ;

    companion object {
        @Composable
        fun current(): DrawnRoom {
            val height = windowHeight()
            return if (height < TIGHT_HEIGHT) {
                Tight
            } else if (height < SNUG_HEIGHT) {
                Snug
            } else {
                Roomy
            }
        }
    }
}

/** The panel every tool sits on, so under a drawing it says the learner touches it. */
@Composable
internal fun DrawnPanel(
    room: DrawnRoom,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val narrow =
        with(LocalDensity.current) {
            LocalWindowInfo.current.containerSize.width
                .toDp()
        } < NARROW_WIDTH
    val top =
        when (room) {
            DrawnRoom.Tight -> 10.dp
            DrawnRoom.Snug -> 12.dp
            DrawnRoom.Roomy -> 16.dp
        }
    ActivityCanvas(modifier, padding = PaddingValues(horizontal = if (narrow) 8.dp else 16.dp, vertical = top)) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { content() }
    }
}

/** A drawing that's only looked at is part of the page, like a picture in a book, and the page's dots fade out around it. */
@Composable
private fun DrawnPicture(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val page = MaterialTheme.colorScheme.background
    Box(
        modifier
            .fillMaxWidth()
            .dropShadow(RectangleShape, Shadow(DOTS_FADE, page, spread = DOTS_FADE))
            .background(page)
            .padding(vertical = if (DrawnRoom.current() == DrawnRoom.Tight) 0.dp else 8.dp),
        contentAlignment = Alignment.Center,
    ) { content() }
}

@Composable
internal fun DrawnTitleView(
    title: DrawnTitle,
    text: String,
    part: StepPart,
    marking: LessonMarking?,
) {
    ReadScene {
        if (part.showsTurn) {
            DrawnPicture {
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    title.pictures.forEach { picture ->
                        Column(
                            Modifier.weight(1f).semantics(mergeDescendants = true) {},
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            DrawnIcon(picture, TITLE_ICON)
                            Text(
                                picture.name,
                                style =
                                    MaterialTheme.typography.titleSmall.copy(
                                        fontWeight = FontWeight.SemiBold,
                                        lineBreak = LineBreak.Heading,
                                    ),
                                textAlign = TextAlign.Center,
                            )
                        }
                    }
                }
            }
        }
        if (part.showsScreen) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                StepTitle(title.title)
                RichText(text, style = MaterialTheme.zoonkType.lessonText, marksTerms = true)
            }
            marking?.map?.let { OpeningMap(it) }
        }
    }
}

/** An icon, or its room while it isn't drawn. */
@Composable
internal fun DrawnIcon(
    named: NamedIcon,
    size: Dp,
    modifier: Modifier = Modifier,
) {
    val icon = named.icon
    if (icon == null) Box(modifier.size(size)) else LessonIconImage(icon, size, modifier)
}

@Composable
internal fun DrawnExplanationView(
    step: LessonStep,
    title: String?,
    screen: DrawnScreen,
    part: StepPart,
    marking: LessonMarking?,
    wasShown: Boolean,
    actions: StepActions,
    navigator: LimitNavigator,
) {
    when (screen) {
        is DrawnScreen.Uses -> {
            ReadScene {
                if (part.showsScreen) {
                    IdeaStrip(marking, step.marks)
                    TeachingText(title, screen.text, marks = null, marksTerms = true)
                }
                if (part.showsTurn) {
                    key(
                        step.id,
                    ) { UseRows(screen.rows, own = actions.exampleLine(step.id).takeIf { step.hasExampleLineSlot }) }
                }
            }
        }

        is DrawnScreen.Tool -> {
            ReadScene {
                if (part.showsScreen) {
                    IdeaStrip(marking, step.marks)
                    TeachingText(title, screen.content.text, marks = step.marks, marksTerms = true)
                }
                if (part.showsTurn) ShownTool(step, screen, wasShown, actions, navigator)
            }
        }

        is DrawnScreen.Still -> {
            ReadScene {
                if (part.showsScreen) IdeaStrip(marking, step.marks)
                if (part.showsTurn) {
                    DrawnPicture {
                        val show = DrawingShow(screen.content.place.toInt())
                        DrawingBoard(
                            screen.drawing,
                            show,
                            MaterialTheme.colorScheme.background,
                            name = spokenItemLine(title ?: screen.content.text),
                            marks = screen.content.marks,
                            look = screen.content.look,
                        )
                    }
                }
                if (part.showsScreen) TeachingText(title, screen.content.text, marks = null, marksTerms = true)
            }
        }

        is DrawnScreen.Watch -> {
            ReadScene {
                if (part.showsScreen) IdeaStrip(marking, step.marks)
                if (part.showsTurn) PlayedDrawing(screen, name = spokenItemLine(title ?: screen.content.text))
                if (part.showsScreen) TeachingText(title, screen.content.text, marks = null, marksTerms = true)
            }
        }

        is DrawnScreen.Try -> {
            val room = DrawnRoom.current()
            val spacing =
                when (room) {
                    DrawnRoom.Tight -> 12.dp
                    DrawnRoom.Snug -> 16.dp
                    DrawnRoom.Roomy -> 20.dp
                }
            QuestionScene(spacing) {
                if (part.showsScreen) IdeaStrip(marking, step.marks)
                if (part.showsTurn) PlayedDrawing(screen, name = spokenItemLine(screen.content.ask))
                if (part.showsScreen) DrawnTask(screen.content.ask, screen.content.text, room)
            }
        }
    }
}

/** They read what's about to happen, press, and the tool does it. Why comes only once it's over. */
@Composable
private fun ShownTool(
    step: LessonStep,
    screen: DrawnScreen.Tool,
    wasShown: Boolean,
    actions: StepActions,
    navigator: LimitNavigator,
) {
    val renderer = screen.tool.frame.renderer ?: return
    val shown = ShownWords(wasShown, screen.content.word, screen.content.after) { actions.finishShown(step.id) }

    ActivityPanelNote(screen.tool.frame) {
        CompositionLocalProvider(LocalIsWatched provides true) {
            renderer.canvas(
                ActivityProps(
                    screen.tool.content,
                    answer = null,
                    expected = null,
                    isCorrect = null,
                    phase = ActivityPhase.Answering,
                    isLocked = true,
                    onAnswerChange = {},
                    cantListen = actions.cantListen,
                    preview = true,
                    shown = shown,
                    stepId = step.id,
                    navigator = navigator,
                    codeLanguage = screen.tool.codeLanguage,
                    score = screen.tool.score,
                ),
            )
        }
    }
}

/** What's new in one quiet line, and what to do in bold, which is enough by itself. */
@Composable
internal fun DrawnTask(
    ask: String,
    text: String?,
    room: DrawnRoom,
) {
    Column(verticalArrangement = Arrangement.spacedBy(if (room == DrawnRoom.Tight) 4.dp else 8.dp)) {
        ContextText(text)
        QuestionTitle(ask)
    }
}

@Composable
private fun OwnUseMark() {
    Box(
        Modifier.size(ROW_ICON).background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            painter = painterResource(R.drawable.ic_person),
            contentDescription = stringResource(R.string.player_your_example),
            modifier = Modifier.size(20.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun UseRows(
    rows: List<NamedIcon>,
    own: Resource<String>?,
) {
    val line = own?.collectShown()?.value?.value

    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        rows.forEachIndexed { index, row ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(row.name, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold)) },
                leading = { DrawnIcon(row, ROW_ICON) },
                leadingIsGlyph = false,
                supporting = row.does?.let { does -> { Text(does, style = MaterialTheme.typography.bodyMedium) } },
            )
        }
        // Last, so a line that's ready after the screen shows moves nothing.
        line?.let {
            ListDivider()
            ListRow(
                headline = {
                    RichInlineText(
                        it,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Normal, lineBreak = LineBreak.Paragraph),
                    )
                },
                leading = { OwnUseMark() },
                leadingIsGlyph = false,
            )
        }
    }
}

/** The drawing of a watch or a try: on the panel where they move something. Like a film, a tap on one they only watch plays it. */
@Composable
private fun PlayedDrawing(
    screen: DrawnScreen.Played,
    name: String,
) {
    val held = LocalDrawnPlay.current
    val play = held?.play
    val show = play?.show ?: DrawingShow(screen.start)
    val task = screen as? DrawnScreen.Try
    val isTouched = task?.movesAt(screen.start).orEmpty().isNotEmpty()
    val touch =
        when {
            held == null -> {
                Modifier
            }

            play?.canMove == true -> {
                Modifier.pointerInput(held) {
                    awaitEachGesture {
                        awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                        held.begin()
                    }
                }
            }

            else -> {
                Modifier.pointerInput(held) { detectTapGestures { held.touch() } }
            }
        }
    val board = @Composable {
        DrawingBoard(
            screen.drawing,
            show,
            if (isTouched) activityCanvasColor() else MaterialTheme.colorScheme.background,
            name = name,
            isTouched = isTouched,
            showsHand = held?.isBegun == false,
            marks = play?.marks.orEmpty(),
            moves = if (play?.canMove == true) task?.movesAt(show.place).orEmpty() else emptyList(),
            onMove = { held?.move(it) },
        )
    }

    if (isTouched) DrawnPanel(DrawnRoom.current(), touch, board) else DrawnPicture(touch, board)
}

/** What came out, and why, with a way to see it again at the end of its line. */
@Composable
fun DrawnVerdict(
    result: DrawnResult,
    held: DrawnPlayState,
) {
    VerdictBar(result.tone, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        VerdictHeader(result.word) {
            if (held.play.canReplay) SeeAgain(enabled = !held.play.isBusy, held::replay)
        }
        DrawnReason(result.line)
    }
}

@Composable
private fun DrawnReason(text: String) {
    if (text.isBlank()) return
    RichText(
        text,
        Modifier.padding(top = 8.dp),
        style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface),
        marksTerms = true,
    )
}

/** The board of the lesson's endings once each item is on its own, however many tries that took. */
@Composable
fun EndingsVerdict(result: StepResult) {
    VerdictBar(FeedbackTone.Right) {
        VerdictHeader(stringResource(R.string.player_all_in_place)) { result.save?.let { VerdictSaveMark(it) } }
        result.feedback?.let { DrawnReason(it) }
    }
}

private val TIGHT_HEIGHT = 656.dp
private val SNUG_HEIGHT = 736.dp
private val NARROW_WIDTH = 376.dp
private val DOTS_FADE = 12.dp
private val TITLE_ICON = 64.dp
private val ROW_ICON = 44.dp
