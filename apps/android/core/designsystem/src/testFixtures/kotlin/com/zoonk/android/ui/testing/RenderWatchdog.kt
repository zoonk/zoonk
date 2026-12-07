package com.zoonk.android.ui.testing

import java.io.FileDescriptor
import java.io.FileOutputStream
import java.io.PrintStream
import kotlin.concurrent.thread
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.nanoseconds
import kotlin.time.Duration.Companion.seconds

/**
 * Ends a review render run that stopped partway, naming the test and every thread's stack: Gradle waits for a
 * hung test for good, and the folder it leaves looks finished.
 */
internal object RenderWatchdog {
    /** Called as each picture starts and once it is drawn, so one that never ends counts too. */
    fun rendered() {
        // Each Android version's tests load this class anew in the same JVM, whose properties they share.
        val watched = System.setProperty(LAST_RENDER, System.nanoTime().toString()) != null
        if (!watched) thread(isDaemon = true, name = "render watchdog", block = ::watch)
    }

    private fun watch() {
        var test = runningTest()
        var since = System.nanoTime()
        while (true) {
            Thread.sleep(CHECK_EVERY.inWholeMilliseconds)
            val running = runningTest()
            // Between tests there is nothing to stall.
            if (running == null || running != test) {
                test = running
                since = System.nanoTime()
            }
            val quiet = (System.nanoTime() - maxOf(since, lastRender())).nanoseconds
            if (test != null && quiet > STALLED_AFTER) stop(test, quiet)
        }
    }

    private fun lastRender() = checkNotNull(System.getProperty(LAST_RENDER)).toLong()

    private fun stop(
        test: String,
        quiet: Duration,
    ) {
        // Gradle takes over System.err and loses what it holds when the JVM halts.
        PrintStream(FileOutputStream(FileDescriptor.err), true).run {
            println("No picture for ${quiet.inWholeSeconds} s, so the renders stopped in $test. Every thread:")
            Thread.getAllStackTraces().forEach { (thread, frames) ->
                println("\"${thread.name}\" ${thread.state}")
                frames.forEach { println("    at $it") }
            }
        }
        Runtime.getRuntime().halt(1)
    }

    /** The app's outermost frame on any thread: the test's own method. */
    private fun runningTest(): String? =
        Thread.getAllStackTraces().values.firstNotNullOfOrNull { frames ->
            frames
                .takeIf { stack -> stack.any { it.className.startsWith("org.junit.runners") } }
                ?.lastOrNull { it.className.startsWith("com.zoonk.android") }
                ?.let { "${it.className}.${it.methodName}" }
        }

    private const val LAST_RENDER = "zoonk.shots.lastRender"
    private val CHECK_EVERY = 10.seconds
    private val STALLED_AFTER = 5.minutes
}
