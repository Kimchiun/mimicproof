package dev.mimicproof.agent

import android.app.UiAutomation
import android.graphics.Rect
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import java.util.concurrent.Executors

fun UiAutomation.shell(command: String): String = ParcelFileDescriptor.AutoCloseInputStream(executeShellCommand(command)).use { String(it.readBytes()) }

/**
 * A window as the window manager has it. Accessibility leaves out the ones that let every tap through, and the ones behind a dialog.
 * The names of other apps are dropped here and never leave the device.
 */
class Layer(
    val id: String,
    /** It belongs to the app under test. */
    val mine: Boolean,
    val toast: Boolean,
    /** A screen or a dialog, and not something small that belongs to one, such as a list under a field. */
    val main: Boolean,
    /** It lets every tap through. */
    val through: Boolean,
    /** Nothing shows through it. */
    val solid: Boolean,
    /** Pictures of it come out black. */
    val secure: Boolean,
    val shown: Boolean,
    /** The app has closed it, and it is only fading out. */
    val leaving: Boolean,
    val frame: Rect,
)

private val WINDOW = Regex("(?m)^  Window #\\d+ Window\\{(\\S+)")
private val MAIN = Regex(" ty=(BASE_)?APPLICATION\\b")
private val OWNER = Regex("package=(\\S+)")
private val FLAGS = Regex("(?m)\\bfl=(.*)$")
private val FRAME = Regex("mFrame=\\[(-?\\d+),(-?\\d+)\\]\\[(-?\\d+),(-?\\d+)\\]")

/** The windows from top to bottom. what: "visible", or a part of the names of the windows to list. Another version of Android may write this list in another way. Then it is empty. */
fun layers(ui: UiAutomation, app: String?, what: String = "visible"): List<Layer> {
    val all = ui.shell("dumpsys window $what")
    val starts = WINDOW.findAll(all).toList()
    return starts.mapIndexedNotNull { i, start ->
        val block = all.substring(start.range.first, starts.getOrNull(i + 1)?.range?.first ?: all.length)
        val owner = OWNER.find(block) ?: return@mapIndexedNotNull null
        val flags = FLAGS.find(block)?.groupValues?.get(1)?.split(' ') ?: return@mapIndexedNotNull null
        val (left, top, right, bottom) = FRAME.find(block)?.destructured ?: return@mapIndexedNotNull null
        Layer(
            id = start.groupValues[1], mine = owner.groupValues[1] == app, toast = " ty=TOAST" in block, main = MAIN in block, through = "NOT_TOUCHABLE" in flags, solid = " fmt=" !in block,
            secure = "SECURE" in flags, shown = "Surface: shown=true" in block, leaving = "mAnimatingExit=true" in block, frame = Rect(left.toInt(), top.toInt(), right.toInt(), bottom.toInt()),
        )
    }
}

private val RESUMED = Regex("(?i)\\bm?(top)?ResumedActivity[:=] ?(.*)")

private val PACKAGE = Regex(" u\\d+ ([^ /]+)/")

/** The apps in front. There can be two when they share the screen. */
fun appsInFront(ui: UiAutomation): List<String> = RESUMED.findAll(ui.shell("dumpsys activity activities")).mapNotNull { PACKAGE.find(it.value)?.groupValues?.get(1) }.distinct().toList()

/** Which screen of the app is in front, with its dialogs. Android knows this as soon as the app has asked for another one, long before the windows on the screen have changed. */
fun front(ui: UiAutomation, app: String?): String =
    RESUMED.findAll(ui.shell("dumpsys activity activities")).map { it.groupValues[2] }.joinToString() + layers(ui, app).filter { it.mine && it.main && !it.leaving }.joinToString { it.id }

/** Whether the keyboard is open and takes keys. Its window is still there while it fades out. */
fun keyboardUp(ui: UiAutomation): Boolean = "mInputShown=false" !in ui.shell("dumpsys input_method")

/** How long after its news the window of a toast may take to come up. */
private const val UP_MS = 1_000L

/**
 * The toasts of the app under test. Accessibility tells when one comes up and what it says, but it has neither its window nor any news of its end.
 * So the news says what, and the window manager says whether it is there.
 */
class Toasts(private val ui: UiAutomation, private val app: () -> String?, /** What to do when one has come up. */ private val changed: () -> Unit) {
    /** at: when it was announced. texts: null for one of another app, which only counts so that the windows are not mixed up. */
    class Toast(val at: Long, val texts: List<String>?) { var window: String? = null }
    class Shown(val toast: Toast, val frame: Rect)

    private val said = ArrayList<Toast>()
    private val news = ArrayList<Toast>()
    private val beside = Executors.newSingleThreadExecutor()

    /** Whether one may be on the screen. */
    val any: Boolean get() = synchronized(said) { said.isNotEmpty() }

    fun heard(at: Long, from: String?, texts: List<String>) {
        val one = Toast(at, if (from == app()) texts.filter { it.isNotBlank() } else null)
        synchronized(said) { said += one }
        if (one.texts != null) beside.execute { confirm(one) }
    }

    /** News alone is no toast that people have seen: a newer one may push it away at once. */
    private fun confirm(one: Toast) {
        while (SystemClock.uptimeMillis() - one.at < UP_MS) if (up().any { it.toast === one }) {
            synchronized(said) { news += one }
            return changed()
        }
    }

    /** Those that are on the screen now, the newest first. */
    @Synchronized fun up(): List<Shown> {
        if (!any) return emptyList()
        val windows = layers(ui, app(), "Toast").filter { it.toast }
        return synchronized(said) {
            // Both lists begin with the newest. A window keeps what it was given, since the next window may come before its news.
            for ((w, one) in windows.filter { w -> said.none { it.window == w.id } }.zip(said.filter { it.window == null }.asReversed())) one.window = w.id
            said.removeAll { one -> if (one.window == null) SystemClock.uptimeMillis() - one.at > UP_MS else windows.none { it.id == one.window } }
            windows.filter { it.shown }.mapNotNull { w -> said.find { it.window == w.id && it.texts != null }?.let { Shown(it, w.frame) } }
        }
    }

    /** Those that have come up since this was asked last. Each is told once, also when it is gone again by now. */
    fun fresh(): List<Toast> = synchronized(said) { news.toList().also { news.clear() } }
}
