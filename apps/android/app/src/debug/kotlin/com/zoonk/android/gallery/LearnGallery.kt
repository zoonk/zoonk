// Debug-only examples for the component gallery.
@file:Suppress("HardcodedComposeText")

package com.zoonk.android.gallery

import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.session.Cover
import com.zoonk.android.feature.session.CoverAction
import com.zoonk.android.feature.session.CoverShelf
import com.zoonk.android.feature.session.LearnCover
import com.zoonk.android.feature.session.StageLesson
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.UpNextStop
import com.zoonk.android.feature.session.startLabel
import com.zoonk.android.feature.stages.Road
import com.zoonk.android.feature.stages.RoadCloser
import com.zoonk.android.feature.stages.RoadMark
import com.zoonk.android.feature.stages.StageRoad
import com.zoonk.android.feature.story.LessonDone
import com.zoonk.android.feature.story.ShareOf
import com.zoonk.android.feature.story.StageEnd
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.api.models.LessonIcon

private fun picture(name: String): LessonIcon {
    val file = "file:///android_asset/gallery/$name.webp"
    return LessonIcon(smallUrl = file, url = file)
}

private val photo =
    Cover(
        "Custom white balance",
        "Why a white plate turns orange under a lamp, and how to fix it.",
        LearnKind.Lesson,
        picture("camera"),
    )
private val call = Cover("Call with Giulia", "Giulia wants to meet for a coffee. Agree on a time with her.", LearnKind.Conversation)
private val fight = Cover("The Trickster", "“Think you know light? Show me.”", LearnKind.Challenge)
private val zu = BuddyLook(belt = Belt.Yellow, energy = 90.0)
private val rows =
    listOf(
        StageLesson("Mixed light sources", picture("window"), false) {},
        StageLesson("Color relationships in composition", picture("paint-palette"), false) {},
        StageLesson("White balance settings", picture("light-bulb"), true) {},
    )

private fun road(
    stage: Int,
    closer: RoadCloser? = null,
    total: Int = 30,
    days: String? = null,
    finished: Boolean = false,
): Road {
    val marks =
        buildList {
            for (n in 1..total) {
                val title =
                    when (n) {
                        11 -> "Color at capture"
                        12 -> "Portraits in daylight"
                        else -> "Light and shadow"
                    }
                add(
                    RoadMark(
                        n.toLong(),
                        title,
                        route = AppRoute.Stage(n.toLong()),
                        done =
                            finished || n < stage || (n == stage && closer != null),
                    ),
                )
                if (n % 3 == 0) {
                    val name = if (closer == RoadCloser.Call) call.title else fight.title
                    add(RoadMark(n.toLong(), name, closer ?: RoadCloser.Trickster, done = finished || n < stage))
                }
            }
        }
    val here = marks.indexOfFirst { it.stage == stage.toLong() && it.closer == closer }
    return Road(marks, if (finished) marks.size else here, if (closer == RoadCloser.Call) "Italian" else "Photography", true, days)
}

@Composable
private fun RoadSample(
    road: Road,
    buddy: BuddyLook = zu,
    view: Long? = null,
) {
    var selected by remember(road, view) { mutableStateOf(view) }
    StageRoad(
        road,
        buddy,
        onMark = { selected = (it as? AppRoute.Stage)?.stageId?.takeIf { n -> n != road.marks.getOrNull(road.current)?.stage } },
        onGoal = { selected = null },
        modifier = Modifier.bleed(pageMargin()),
        selectedStage = selected,
    )
}

@Composable
private fun Sample(
    cover: Cover,
    action: String = cover.startLabel(),
    second: String? = null,
    progress: Float? = null,
    lessons: List<StageLesson> = emptyList(),
) {
    CoverShelf(lessons) {
        LearnCover(cover, CoverAction(action, {}), second = second?.let { CoverAction(it, {}) }, progress = progress)
    }
}

@Composable
private fun StorySample(
    action: String = "Continue",
    content: @Composable () -> Unit,
) {
    var press by remember { mutableIntStateOf(0) }
    key(press) {
        CelebrationScope(play = press > 0) {
            Stage(Modifier.bleed(pageMargin()).height(if (isLargeText()) 860.dp else 600.dp)) { content() }
        }
    }
    TaskActionBar { TaskActions { main -> Button(onClick = { press++ }, modifier = main) { Text(action) } } }
}

internal val learnPieces =
    listOf(
        GallerySection("Stage road") {
            RoadSample(road(1))
            RoadSample(road(13), view = 12)
            RoadSample(road(11, days = "12 days"))
            RoadSample(road(12, RoadCloser.Trickster))
            RoadSample(road(12, RoadCloser.Call), BuddyLook(BuddyKind.Noodle, belt = Belt.Green))
            RoadSample(road(11, total = 12, days = "2 days"), BuddyLook(BuddyKind.Beep, belt = Belt.Blue))
            RoadSample(road(12, total = 12, finished = true), BuddyLook(BuddyKind.Otto, belt = Belt.Red))
        },
        GallerySection("Lesson cover") {
            RoadSample(road(11))
            Sample(photo, lessons = rows)
        },
        GallerySection("Lesson in progress") {
            Sample(photo, "Continue", progress = 0.45f)
            Sample(photo.copy(held = true, line = "You’ve used your free lessons. More on January 12."), "Subscribe")
            Sample(photo.copy(picture = null))
        },
        GallerySection("Stage closers") {
            Sample(fight)
            Sample(call)
        },
        GallerySection("Review and mock") {
            Sample(Cover("Review", "10 questions on what you’ve learned.", LearnKind.Review), second = "Skip")
            Sample(Cover("Mock exam", "5 h 30 · 90 questions", LearnKind.Mock), second = "Skip")
        },
        GallerySection("Essay and test") {
            Sample(Cover("Essay", "How cities can make their streets safer.", LearnKind.Essay), second = "Skip")
            Sample(Cover("Test", "6 questions on color and light.", LearnKind.Test), second = "Skip")
            Sample(Cover("Your exam is over", "Add your result, or keep going from where you are.", null), "Keep studying", "Add result")
        },
        GallerySection("Long words") {
            Sample(
                photo.copy(
                    title = "Weißabgleichseinstellungen",
                    line = "Warum ein weißer Teller unter einer Lampe orange aussieht und was du dagegen tun kannst.",
                ),
                "Weiterlernen",
                "Überspringen",
            )
            Sample(
                photo.copy(
                    title = "Configurações de iluminação",
                    line = "Por que um prato branco fica laranja sob a luz de uma lâmpada e como corrigir isso.",
                ),
                "Continuar",
                "Pular",
                lessons =
                    listOf(
                        StageLesson("Lichtempfindlichkeit", null, false),
                        StageLesson("Configurações de iluminação", picture("camera"), true),
                    ),
            )
        },
        GallerySection("Lesson done") {
            StorySample { LessonDone(11, listOf(StopStatus.Done, StopStatus.Done, StopStatus.Todo, StopStatus.Later), 39, 18) }
            StorySample { LessonDone(11, List(4) { StopStatus.Done }, 41, 18) }
        },
        GallerySection("Stage complete") {
            StorySample { StageEnd(11, road(12), zu, 0.40, 0.43) }
            StorySample { StageEnd(12, road(12, RoadCloser.Trickster), zu, 0.43, 0.47) }
            StorySample { StageEnd(12, road(12, RoadCloser.Call), BuddyLook(BuddyKind.Noodle), 0.23, 0.26, ShareOf.Level("A1")) }
        },
        GallerySection("Exam and goal") {
            StorySample { StageEnd(17, road(18).copy(goal = "ENEM 2027"), zu, 0.142, 0.1449, ShareOf.Exam("ENEM 2027")) }
            StorySample { StageEnd(11, road(11, total = 11, finished = true), zu, 0.97, 1.0) }
        },
        GallerySection("Up next") {
            StorySample(photo.startLabel()) {
                UpNextStop(
                    Cover(
                        "Mixed light sources",
                        "A window on one side, a lamp on the other. Get one skin color.",
                        LearnKind.Lesson,
                        picture("window"),
                    ),
                )
            }
        },
        GallerySection("Up next closers") {
            StorySample(fight.startLabel()) { UpNextStop(fight) }
            StorySample(call.startLabel()) { UpNextStop(call) }
        },
    )
