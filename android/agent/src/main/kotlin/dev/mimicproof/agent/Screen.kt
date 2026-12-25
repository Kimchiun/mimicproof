package dev.mimicproof.agent

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.UiAutomation
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Region
import android.graphics.RegionIterator
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Base64
import android.view.InputDevice
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

private const val FRAME_MS = 17L
/** How often a field has to answer the same, a frame apart, until that is what it makes of a text. Compose fields have had the text at the second answer in all of 90 tries. */
private const val SAME_TEXT = 6
/** If getting an element takes longer than this, the app was asked. What is known already takes a few microseconds. This only decides how to go on, not what is read. */
private const val ASKED_NS = 700_000L
/** How long the news of a click may take from the app to us once the app has sent it. Only waited for when nothing is heard. */
private const val NEWS_MS = 500L
/** Windows in which the system asks for something on behalf of the app, such as a permission. */
private val ASKING = setOf("android", "com.android.packageinstaller", "com.google.android.packageinstaller", "com.android.permissioncontroller", "com.google.android.permissioncontroller")
/** Views that only hold others, or draw no more than a color. Everything else may draw anything. */
private val PLAIN = setOf("View", "ViewGroup", "FrameLayout", "LinearLayout", "RelativeLayout", "GridLayout", "TableLayout", "TableRow", "ScrollView", "HorizontalScrollView", "RecyclerView", "ListView", "ViewPager", "ComposeView")
/** Steps in brightness, of 255. Below the first, people see nothing (5%). Above the second, they can read it (20%). */
private const val NOTHING = 13
private const val CLEAR = 51
private const val MOST_LETTERS = 200
private const val MOST_TEXTS = 20
/** How many texts of an element are looked at again while the finger is down. Each takes a few milliseconds. */
private const val MOST_WATCHED = 8
/** How much of a text has to be free of what the thing on top draws to tell something from a picture. Two spaces between the words on top are enough. */
private const val ENOUGH = 0.05
/** The part of a line in which every letter draws something: above it are only tall letters, below it only tails. */
private const val BAND_TOP = 0.36f
private const val BAND_BOTTOM = 0.78f
/** Some letters are faint by themselves, such as a dot. */
private const val MOST = 0.9
/** How much of a text is enough to tell people which element is meant. */
private const val MOST_LABEL = 40
/** Where a text was cut, and where the rest of it ends. */
private const val CUT = '\uFDD4'
private const val END = '\uFDD5'
/** How often to look whether a window is gone while there is no news of it. */
private const val LOOK_MS = 50L
/** What the ids of toasts begin with. */
private const val TOAST = "toast"
/** Views whose content is only a picture to us. */
private val PAINTED = setOf("SurfaceView", "TextureView")

class Screen(private val ui: UiAutomation) {
    /** The result of reading the screen once. What comes later in the list is drawn on top. */
    private class Seen(val key: String, val parent: Seen?, val info: AccessibilityNodeInfo, val bounds: Rect, val window: AccessibilityWindowInfo) {
        val depth: Int = (parent?.depth ?: -1) + 1
        val kind = info.className?.toString().orEmpty().substringAfterLast('.')
    }

    private val lock = Object()
    private var revision = 1L
    private var lastPrint = 0
    private var lastRevision = -1L
    private var lastReadAt = 0L
    private var lastWindows: List<AccessibilityWindowInfo> = emptyList()
    /** Each element and the text it had on the screen the engine saw last. */
    private var shown: Map<String, String> = emptyMap()
    /** The app under test. Other apps are not read, tapped or put in a picture, even if one of them comes to the front. */
    @Volatile private var app: String? = null
    /** Another app with a window on the screen that was read last. */
    private var other: String? = null
    /** The app under test had no window then. When it crashes, Android puts up a window of its own and stops telling what is behind that. */
    private var gone = false
    private var filling: Set<Int> = emptySet()
    /** Elements that said they were clicked since the last tap began. null: one that was gone before it could be asked who it is. */
    private val clicked = ArrayList<String?>()
    /** Clicks that were reported, but the app has not told yet by which element. */
    private var arriving = 0
    private var tappedAt = 0L
    /** What a tap is expected to click: the element and everything inside it, how that kind of element looks, its class, and its words. */
    private class Expected(val keys: Set<String>, val kind: String, val type: String?, val words: List<String>)
    private var expected: Expected? = null
    /** Kinds of elements that have said it when a tap of ours clicked them. Some toolkits never do, so silence only means something for these. */
    private val telling = HashSet<String>()
    private val service: AccessibilityServiceInfo
    private val toasts = Toasts(ui, { app }, ::bump)
    /** The toasts that were on the screen the engine saw last. */
    private var lastToasts: List<Long> = emptyList()
    /** When the last action began. A toast from before that is no answer to it, even if we hear of it later. */
    private var actedAt = 0L
    /** The windows of the app that were read last, from top to bottom. */
    private var own: List<AccessibilityWindowInfo> = emptyList()
    /** Windows that did not answer while another app was in front, and the name of that app. */
    private val strangers = HashMap<Int, String>()
    private val beside = Executors.newSingleThreadExecutor()
    /** The list of the window manager cannot be read on this device, so nobody knows of the windows that accessibility leaves out. */
    @Volatile private var blind = false

    init {
        service = ui.serviceInfo.apply {
            flags = flags or AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS or
                AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS or AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
        }
        ui.serviceInfo = service
        ui.setOnAccessibilityEventListener { e ->
            if (e.eventType == AccessibilityEvent.TYPE_NOTIFICATION_STATE_CHANGED && e.className?.startsWith("android.widget.Toast") == true) toasts.heard(e.eventTime, e.packageName?.toString(), e.text.map { it.toString() })
            // One that is older than the last tap belongs to the tap before it.
            if ((e.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED || e.eventType == AccessibilityEvent.TYPE_VIEW_LONG_CLICKED) && synchronized(lock) { (e.eventTime >= tappedAt).also { if (it) arriving++ } }) heard(e)
            // The keyboard and the status bar change all the time. News of windows, which has no sender, always counts.
            val from = e.packageName?.toString()
            if (app == null || from == null || from == app || from in ASKING || e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) bump()
        }
    }

    private fun heard(e: AccessibilityEvent) {
        // The app answers this, and it may be busy with what the click started.
        val key = e.source?.let { "w${it.windowId}:${it.hashCode()}" }
        synchronized(lock) {
            arriving--
            lock.notifyAll()
            if (e.eventTime < tappedAt) return
            // An app that draws its list anew at once has no element to show for the click any more. Then the news still says what was clicked.
            val ours = expected?.let { (if (key != null) key in it.keys else e.className?.toString() == it.type && e.text.isNotEmpty() && e.text.map { t -> t.toString() } == it.words) } == true
            clicked += if (ours) expected!!.keys.first() else key
            if (ours) telling += expected!!.kind
        }
    }

    private fun bump() = synchronized(lock) { revision++; lock.notifyAll() }

    fun handle(method: String, p: JSONObject): Any = when (method) {
        "app" -> JSONObject().also { app = p.getString("package"); strangers.clear(); actedAt = SystemClock.uptimeMillis() }
        "snapshot" -> { spare = p.optInt("spare", 0); snapshot(p.optLong("settleMs", 0)) }
        "waitForChange" -> JSONObject().put("changed", waitForChange(p.getLong("since"), p.getLong("timeoutMs")))
        "reveal" -> acting { reveal(p.getString("node")) }
        "inspect" -> inspect(p.getJSONArray("nodes"), p.getString("part") == "text")
        "behind" -> JSONObject().put("behind", behind())
        "setText" -> acting { actedAt = SystemClock.uptimeMillis(); setText(p.getString("node"), p.getString("text")) }
        "press" -> press(p.getString("node"), p.getInt("x"), p.getInt("y"), p.optLong("holdMs", 0))
        "swipe" -> acting { swipe(p.getInt("x1"), p.getInt("y1"), p.getInt("x2"), p.getInt("y2")) }
        "closeKeyboard" -> JSONObject().put("keyboard", acting { closeKeyboard(p.optString("node").ifEmpty { null }, p.getLong("timeoutMs")) })
        "key" -> acting { if (p.getInt("code") == KeyEvent.KEYCODE_BACK) back() else { actedAt = SystemClock.uptimeMillis(); key(p.getInt("code")) } }
        "screenshot" -> screenshot(p.getJSONArray("mask"))
        else -> throw IllegalArgumentException("unknown request: $method")
    }

    /** A screen read before an action is no proof that the screen has settled. */
    private fun <T> acting(f: () -> T): T { lastRevision = -1; return f() }

    /** What was read in one go. other: another app with a window on the screen. filling: windows in which Android offers to fill in or to save what the owner of the device typed before. */
    private class Look(val nodes: List<Seen>, val windows: List<AccessibilityWindowInfo>, val own: List<AccessibilityWindowInfo>, val other: String?, val gone: Boolean, val filling: Set<Int>)

    private var reader = Executors.newSingleThreadExecutor()
    /** The window that is being asked for its elements. */
    private class Asked { @Volatile var window = -1 }

    /**
     * When an app ends while it is asked something, Android waits five seconds for the answer. So ask on another thread,
     * and as soon as the window is gone, leave that thread to itself. That is how a crash is noticed at once. null: the window has gone.
     * Another app that has just come to the front may be busy for long. It is not part of the test, so do not wait for it either.
     */
    private fun <T : Any> ask(asked: Asked, question: () -> T): T? {
        val job = reader.submit(Callable { question() })
        while (true) {
            try { return job.get(100, TimeUnit.MILLISECONDS) } catch (_: TimeoutException) {} catch (e: ExecutionException) { throw e.cause ?: e }
            val at = asked.window
            if (at >= 0 && (ui.windows.none { it.id == at } || strange(at))) {
                reader.shutdown()
                reader = Executors.newSingleThreadExecutor()
                return null
            }
        }
    }

    /** Whether this window can only be one of another app. Nobody but the app itself says whose window it is, so this looks at which app is in front. */
    private fun strange(window: Int): Boolean {
        if (app == null || own.any { it.id == window }) return false
        val front = appsInFront(ui)
        if (front.isEmpty() || front.any { it == app || it in ASKING }) return false
        strangers[window] = front.first()
        return true
    }

    /** Asks the app for the element as it is now. false: it is gone. */
    private fun renew(s: Seen): Boolean = ask(Asked().apply { window = s.window.id }) { s.info.refresh() } == true

    /** inside: false only finds out which windows there are. */
    private fun read(inside: Boolean = true): List<Seen> {
        // To tell two frames of an animation apart, the time between reads has to be longer than one frame.
        val early = lastReadAt + FRAME_MS - SystemClock.uptimeMillis()
        if (early > 0) SystemClock.sleep(early)
        // If only the position changes, no event arrives and the system returns old values. Clear them before every read.
        forget()
        var closed = false
        while (true) {
            val asked = Asked()
            val found = ask(asked) { look(asked, inside) } ?: continue
            if (found.filling.isNotEmpty() && !closed) { closed = true; stopFilling(); continue }
            lastWindows = found.windows
            own = found.own
            other = found.other
            gone = found.gone
            filling = found.filling
            lastReadAt = SystemClock.uptimeMillis()
            // When something changes that the system has kept, it asks the app for it and lets nobody see the list of windows until the answer is here. If the app has just crashed, that takes five seconds.
            forget()
            return found.nodes
        }
    }

    private fun look(asked: Asked, inside: Boolean): Look {
        val out = ArrayList<Seen>()
        val windows = ui.windows.sortedBy { it.layer }
        val own = ArrayList<AccessibilityWindowInfo>()
        var other: String? = null
        var gone = app != null
        val filling = HashSet<Int>()
        // The status bar and the keyboard are not part of the test. They only matter when they block touches.
        for (w in windows) if (w.type == AccessibilityWindowInfo.TYPE_APPLICATION) {
            strangers[w.id]?.let { if (w.isActive || other == null) other = it }
            if (w.id in strangers) continue
            asked.window = w.id
            val root = w.root ?: continue
            val owner = root.packageName?.toString()
            if (owner == "android" && fills(root)) filling += w.id
            else if (app == null || owner == app || owner in ASKING) { gone = false; if (owner == app) own.add(0, w); if (inside) visit(root, null, w, out) } else if (w.isActive || other == null) other = owner
        }
        asked.window = -1
        return Look(out, windows, own, other, gone, filling)
    }

    /** Only looks at the ids of the first few layers, not at what is offered. */
    private fun fills(n: AccessibilityNodeInfo, depth: Int = 0): Boolean =
        n.viewIdResourceName?.startsWith("android:id/autofill") == true || (depth < 6 && (0 until n.childCount).any { i -> n.getChild(i)?.let { fills(it, depth + 1) } == true })

    /** What Android offers to fill in belongs to the owner of the device and not to the test. This closes the window and changes no setting. */
    private fun stopFilling() { ui.shell("cmd autofill destroy sessions") }

    /** Makes the system ask the app again instead of using what it has kept. */
    private fun forget() { if (Build.VERSION.SDK_INT >= 34) ui.clearCache() else ui.serviceInfo = service }

    /**
     * Adds an element and everything inside it. Each question to the app takes a few milliseconds, and its answer brings up to 50 more elements along, children before grandchildren.
     * On a screen with many rows, those are the rows without what is in them. Since the rows are then known, every text in them would be asked for one by one.
     * If that begins, what is known is dropped and the element is asked for again, together with what is inside.
     */
    private fun visit(n: AccessibilityNodeInfo, parent: Seen?, w: AccessibilityWindowInfo, out: MutableList<Seen>, again: () -> Unit = {}) {
        val b = Rect().also { n.getBoundsInScreen(it) }
        // The same View keeps the same key across snapshots.
        val seen = Seen("w${w.id}:${n.hashCode()}", parent, n, b, w)
        out += seen
        val kids = ArrayList<Pair<Int, List<Seen>>>()
        for (i in 0 until n.childCount) {
            val before = System.nanoTime()
            val c = n.getChild(i) ?: continue
            if (i == 0 && n.childCount > 2 && c.childCount == 0 && System.nanoTime() - before > ASKED_NS) again()
            kids += c.drawingOrder to ArrayList<Seen>().also { visit(c, seen, w, it) { forget(); n.getChild(i) } }
        }
        for ((_, all) in kids.sortedBy { it.first }) out += all
    }

    private fun print(nodes: List<Seen>) = nodes.fold(1) { h, s ->
        31 * h + listOf(s.key, s.bounds, s.info.text?.toString(), s.info.isEnabled, s.info.isChecked, s.info.isFocused, s.info.isVisibleToUser).hashCode()
    }

    private fun words(nodes: List<Seen>): Map<String, String> {
        val out = HashMap<String, StringBuilder>()
        for (s in nodes) {
            val t = (s.info.contentDescription ?: if (s.info.isEditable) null else s.info.text) ?: continue
            for (p in generateSequence(s) { it.parent }) out.getOrPut(p.key) { StringBuilder() }.append(t).append('\n')
        }
        return out.mapValues { it.value.toString() }
    }

    private fun snapshot(settleMs: Long): JSONObject {
        val deadline = SystemClock.uptimeMillis() + settleMs
        var at: Long
        var nodes: List<Seen>
        var settled = false
        while (true) {
            at = synchronized(lock) { revision }
            nodes = read()
            val now = print(nodes)
            // If it equals the screen read before and there was no event in between, it has settled.
            if (settleMs > 0 && now == lastPrint && at == lastRevision) settled = true
            lastPrint = now
            lastRevision = at
            if (settled || SystemClock.uptimeMillis() >= deadline) break
        }
        shown = words(nodes)
        val up = toasts.up()
        // Nothing tells when a toast goes away.
        if (up.map { it.toast.at } != lastToasts) {
            lastToasts = up.map { it.toast.at }
            synchronized(lock) { if (revision == at) { at = ++revision; lastRevision = at } }
        }
        val view = Rect(0, 0, 0, 0)
        for (s in nodes) view.union(s.bounds)
        val list = JSONArray()
        for ((i, s) in nodes.withIndex()) list.put(json(s, i, nodes))
        for (t in up) t.toast.texts!!.forEachIndexed { i, text -> list.put(json(t, i, text.trim())) }
        // What the keyboard covers counts as outside the screen. That way the engine scrolls the elements under it up.
        for (k in keyboards()) if (!k.isEmpty && k.top > view.top) view.bottom = minOf(view.bottom, k.top)
        return JSONObject().put("revision", at).put("settled", settled).put("width", view.right).put("height", view.bottom).put("nodes", list)
            .put("unread", JSONArray(nodes.filter { it.info.isVisibleToUser && it.kind in PAINTED }.map { JSONObject().put("id", it.key).put("what", called(it)) })).putOpt("other", other).put("gone", gone)
            .put("toast", toasts.any).put("toasts", JSONArray(toasts.fresh().map { JSONObject().put("texts", JSONArray(it.texts)).put("before", it.at < actedAt) })).put("blind", blind)
    }

    /** A toast is on top of everything, and it takes no taps. */
    private fun json(t: Toasts.Shown, index: Int, text: String) = JSONObject()
        .put("id", "$TOAST${t.toast.at}:$index").put("toast", true).put("role", "text").put("text", text).put("name", text)
        .put("secure", false).put("enabled", true).put("editable", false).put("visible", true).put("bounds", json(t.frame))

    private fun json(r: Rect) = JSONObject().put("x", r.left).put("y", r.top).put("width", r.width()).put("height", r.height())

    private fun json(s: Seen, index: Int, all: List<Seen>): JSONObject {
        val n = s.info
        val cls = s.kind
        val text = n.text?.toString()?.takeIf { it.isNotBlank() }
        val hint = if (n.isShowingHintText) text else n.hintText?.toString()
        val role = when {
            n.isEditable -> "textbox"
            cls.contains("Switch") || cls.contains("Toggle") -> "switch"
            cls.contains("CheckBox") -> "checkbox"
            cls.contains("RadioButton") -> "radio"
            cls.contains("Button") -> "button"
            cls.contains("Spinner") -> "combobox"
            Build.VERSION.SDK_INT >= 28 && n.isHeading -> "heading"
            cls.contains("ImageView") -> if (n.isClickable) "button" else "image"
            // A list of Compose only says that it holds a collection. So do bars with tabs, and those have one row.
            cls.contains("RecyclerView") || cls.contains("ListView") || n.collectionInfo?.let { it.rowCount != 1 } == true -> "list"
            text != null -> "text"
            else -> "other"
        }
        val label = n.labeledBy?.text?.toString()
        val name = n.contentDescription?.toString() ?: label ?: (if (n.isEditable) hint else text)
            ?: if (n.isClickable) inner(s, index, all) else null
        return JSONObject()
            .put("id", s.key).putOpt("parent", s.parent?.key).put("role", role)
            .putOpt("testId", n.viewIdResourceName?.substringAfter(":id/"))
            .putOpt("name", name?.trim())
            .apply {
                // Not even the length of a password is sent out.
                if (!n.isPassword && !n.isEditable) putOpt("text", text?.trim())
                if (!n.isPassword && n.isEditable) put("value", if (n.isShowingHintText) "" else text.orEmpty())
                if (n.isCheckable) put("checked", n.isChecked)
                if (n.isFocused) put("focused", true)
                // A list makes Views only for the rows that can be seen. What is in a plain box that scrolls stays in the tree.
                if (n.isScrollable && n.collectionInfo != null) put("more", true)
            }
            .put("secure", n.isPassword).put("enabled", n.isEnabled && pressed(s)?.info?.isEnabled != false).put("editable", n.isEditable)
            .put("visible", if (n.isVisibleToUser) !s.bounds.isEmpty else scrolledAway(s) || underKeyboard(s))
            .put("bounds", json(s.bounds))
    }

    /** The element that reacts when this one is tapped. Tapping a text makes the button around it react. */
    private fun pressed(s: Seen): Seen? = generateSequence(s) { it.parent }.firstOrNull { it.info.isClickable }

    /** A group that can be tapped takes the text inside it as its name. */
    private fun inner(s: Seen, index: Int, all: List<Seen>): String? =
        all.subList(index + 1, all.size).takeWhile { it.depth > s.depth }.mapNotNull { it.info.contentDescription ?: it.info.text }
            .joinToString(" ").takeIf { it.isNotBlank() }

    /** Elements that scrolling would bring up. Hidden Views are not in the accessibility tree at all. */
    private fun scrolledAway(s: Seen): Boolean {
        val box = generateSequence(s.parent) { it.parent }.firstOrNull { it.info.isScrollable && it.info.isVisibleToUser } ?: return false
        // Inside the part of the box that shows, there is another reason why nobody can see it: it is transparent.
        return s.bounds.isEmpty || !Rect.intersects(s.bounds, box.bounds)
    }

    /** Android says of these that nobody can see them. Closing the keyboard or scrolling brings them up. */
    private fun underKeyboard(s: Seen) = !s.bounds.isEmpty && keyboards().any { it.contains(s.bounds) }
    private fun keyboards() = lastWindows.filter(::isKeyboard).map { w -> Rect().also { w.getBoundsInScreen(it) } }
    private fun isKeyboard(w: AccessibilityWindowInfo) = w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD

    /**
     * Closes the keyboard with the Back key, as people do. key: only if the keyboard lies on this element.
     * none: it does not, or there is no keyboard. stays: it is still up. left: if the keyboard goes away by itself at that very moment, the app gets the key and may go back to the screen before.
     */
    private fun closeKeyboard(key: String?, timeoutMs: Long): String {
        val nodes = read()
        if (keyboards().isEmpty()) return "none"
        if (key != null && nodes.none { s -> s.key == key && keyboards().any { Rect.intersects(it, s.bounds) } }) return "none"
        val deadline = SystemClock.uptimeMillis() + timeoutMs
        val was = front(ui, app)
        var pressed = false
        while (SystemClock.uptimeMillis() < deadline) {
            val before = ui.windows
            if (before.none(::isKeyboard)) break
            // While the keyboard fades out by itself, the app gets the key already. Whoever got it going down acts when it comes up again, and does nothing if it is called off.
            // So ask in between. The keyboard has the key if it is still up now, and if it goes away after that, the app takes no notice of a key that it has not seen going down.
            if (!key(KeyEvent.KEYCODE_BACK) { keyboardUp(ui) }) { synchronized(lock) { lock.wait(LOOK_MS) }; continue }
            pressed = true
            // Something small may take the key first, such as a list under the field.
            val small = before.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.map { it.id }
            while (SystemClock.uptimeMillis() < deadline) {
                val now = ui.windows
                if (now.none(::isKeyboard) || !now.map { it.id }.containsAll(small)) break
                synchronized(lock) { lock.wait(LOOK_MS) }
            }
        }
        // It has gone away by itself.
        if (!pressed) return "none"
        return if (front(ui, app) != was) "left" else if (ui.windows.any(::isKeyboard)) "stays" else "closed"
    }

    /**
     * Returns as soon as the screen changes. An animation that only moves things may send no events,
     * so while there are none, the screen is read again and compared.
     */
    private fun waitForChange(since: Long, timeoutMs: Long): Boolean {
        val deadline = SystemClock.uptimeMillis() + timeoutMs
        while (true) {
            synchronized(lock) {
                if (revision != since) return true
                val left = deadline - SystemClock.uptimeMillis()
                if (left <= 0) return false
                lock.wait(minOf(left, 100))
                if (revision != since) return true
            }
            if (print(read()) != lastPrint) { bump(); return true }
        }
    }

    /**
     * Decides whether target receives a touch at this point. Android has no API for this,
     * so it is worked out from the order of windows, the drawing order and the properties known to handle touches.
     */
    private fun receives(nodes: List<Seen>, target: String, x: Int, y: Int): JSONObject {
        val me = nodes.firstOrNull { it.key == target } ?: return told("blocked", "gone")
        // In lists that recycle, the same View may turn into another item.
        if (words(nodes)[target].orEmpty() != shown[target].orEmpty()) return told("blocked", "changed")
        for (w in lastWindows.asReversed()) {
            if (w.id == me.window.id) break
            if (touchable(w).contains(x, y)) return told("blocked", windowCause(w), w.title?.toString())
        }
        val button = pressed(me)
        var doubt: Seen? = null
        for (s in nodes.asReversed()) {
            if (s.window.id != me.window.id || !s.info.isVisibleToUser || !s.bounds.contains(x, y)) continue
            // If it reaches target itself, something inside it or a group around it, nothing is on top.
            if (inside(s, me) || inside(me, s)) break
            if (consumes(s.info)) return blocked(label(s))
            // Parts of the same button. A tap that they do not take goes on to the button. Compose adds such a part to every button.
            if (button != null && pressed(s) === button) continue
            if (doubt == null) doubt = s
        }
        val d = doubt ?: return JSONObject().put("kind", "yes")
        return told("unknown", "maybeOver", label(d))
    }

    private fun inside(a: Seen, b: Seen) = generateSequence(a) { it.parent }.any { it === b }

    private fun consumes(n: AccessibilityNodeInfo) =
        n.isClickable || n.isLongClickable || n.isContextClickable || n.isScrollable || n.isEditable

    /** One letter and where it is drawn. Spaces have a place, too. */
    private class Letter(val blank: Boolean, val at: Rect)

    /** Where each letter of a text is. The parts that are cut off are left out. null if the element cannot tell. */
    private fun letters(s: Seen): List<Letter>? {
        val text = s.info.text?.toString().orEmpty()
        val key = AccessibilityNodeInfo.EXTRA_DATA_TEXT_CHARACTER_LOCATION_KEY
        val wanted = Bundle().apply {
            putInt(AccessibilityNodeInfo.EXTRA_DATA_TEXT_CHARACTER_LOCATION_ARG_START_INDEX, 0)
            putInt(AccessibilityNodeInfo.EXTRA_DATA_TEXT_CHARACTER_LOCATION_ARG_LENGTH, minOf(text.length, MOST_LETTERS))
        }
        if (text.isBlank() || key !in s.info.availableExtraData || !s.info.refreshWithExtraData(key, wanted)) return null
        @Suppress("DEPRECATION")
        val places = s.info.extras.getParcelableArray(key) ?: return null
        return places.mapIndexedNotNull { i, p -> (p as? RectF)?.let { Letter(text[i].isWhitespace(), Rect().also(it::roundOut)) } }.filter { !it.at.isEmpty }
    }

    /**
     * Looks closely at whether people can see each element. Two things are put together:
     * what is drawn later at that place, and a picture of the screen, which never leaves the device.
     */
    private fun inspect(keys: JSONArray, words: Boolean): JSONArray {
        // The picture takes longer than this answer, so asking for both at once costs no time.
        val asked = beside.submit(Callable { visible() })
        val nodes = read()
        val ink = picture()
        val layers = asked.get()
        val out = JSONArray()
        for (i in 0 until keys.length()) {
            val key = keys.getString(i)
            val me = nodes.firstOrNull { it.key == key }
            out.put(when {
                // Nothing lies on a toast.
                key.startsWith(TOAST) -> JSONObject().put("covered", "no")
                me == null -> JSONObject().put("covered", "unsure").put("cause", "gone").put("moving", true)
                else -> inspect(me, nodes, ink, words, passing(me.window, layers))
            })
        }
        return out
    }

    private fun picture(): Ink? = ui.takeScreenshot()?.let { Ink(if (it.config == Bitmap.Config.HARDWARE) it.copy(Bitmap.Config.ARGB_8888, false) else it) }

    private fun visible(): List<Layer> = layers(ui, app).filter { it.shown }.also { blind = it.isEmpty() }

    /** The windows above this one that let every tap through. Accessibility does not tell of them. */
    private fun passing(w: AccessibilityWindowInfo, layers: List<Layer>): List<Layer> {
        // Both lists begin at the top, and those that accessibility leaves out are the last ones of the app.
        val at = own.indexOfFirst { it.id == w.id }
        val mine = layers.withIndex().filter { (_, l) -> l.mine && !l.through }.getOrNull(at)?.index ?: layers.size
        return layers.take(mine).filter { it.through }
    }

    /**
     * Whether people may see something of the app that was not read. While a dialog is open, Android does not tell of the windows behind it.
     * Some dialogs fill the whole screen without saying so. If what is left of the picture without their texts and pictures has one color, there is nothing to read behind them.
     */
    private fun behind(): Boolean {
        val mine = visible().filter { it.mine && !it.through }
        if (mine.size <= own.size) return false
        val open = Region()
        val cover = Region()
        for ((i, w) in mine.withIndex()) {
            if (i >= own.size) open.op(Region(w.frame).apply { op(cover, Region.Op.DIFFERENCE) }, Region.Op.UNION)
            if (w.solid) cover.op(w.frame, Region.Op.UNION)
        }
        if (open.isEmpty) return false
        if (mine.any { it.secure }) return true
        val nodes = read().filter { it.info.isVisibleToUser && !it.bounds.isEmpty }
        val ink = picture() ?: return true
        for (w in lastWindows) if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION) open.op(Rect().also { w.getBoundsInScreen(it) }, Region.Op.DIFFERENCE)
        val (boxes, drawn) = nodes.partition { it.info.text.isNullOrBlank() && it.kind in PLAIN }
        for (s in drawn) open.op(s.bounds, Region.Op.DIFFERENCE)
        // The dialog may have parts in different colors, such as a bar at the top.
        for (box in boxes.filter { it.parent != null }.map { it.bounds }.distinct()) {
            val part = Region(open).apply { op(box, Region.Op.INTERSECT) }
            if (!part.isEmpty && ink.steps(part) < NOTHING) open.op(part, Region.Op.DIFFERENCE)
        }
        return !open.isEmpty && ink.steps(open) >= NOTHING
    }

    private fun inspect(me: Seen, nodes: List<Seen>, ink: Ink?, words: Boolean, passing: List<Layer>): JSONObject {
        fun say(covered: String, by: Pair<String, String?>? = null) = JSONObject().put("covered", covered).apply { by?.let { (cause, what) -> put("cause", cause).put("what", what) } }
        // Scrolling brings it up.
        if (me.bounds.isEmpty || (!me.info.isVisibleToUser && !underKeyboard(me))) return say("no")
        val texts = nodes.filter { inside(it, me) && it.info.isVisibleToUser && !it.info.text.isNullOrBlank() && !it.info.isPassword }.take(MOST_TEXTS)
        val spots = texts.mapNotNull(::letters).flatten()
        val glyphs = spots.filter { !it.blank }.map { it.at }
        val area = Region().apply { if (glyphs.isEmpty()) set(me.bounds) else glyphs.forEach { op(it.left, it.top + (it.height() * BAND_TOP).toInt(), it.right, it.top + (it.height() * BAND_BOTTOM).toInt(), Region.Op.UNION) } }
        if (Rect().also { renew(me); me.info.getBoundsInScreen(it) } != me.bounds) return say("unsure", "moved" to null).put("moving", true)

        // Nothing shows through a keyboard.
        if (Region(area).apply { keyboards().forEach { op(it, Region.Op.DIFFERENCE) } }.isEmpty) return say("yes", "keyboard" to null)
        val left = Region(area)
        val over = ArrayList<Pair<String, String?>>()
        /** The places where what lies on top draws something itself. */
        val theirs = Region()
        for (w in lastWindows.asReversed()) {
            if (w.id == me.window.id) break
            val box = Rect().also { w.getBoundsInScreen(it) }
            if (!Region(area).op(box, Region.Op.INTERSECT)) continue
            over += windowCause(w) to w.title?.toString()
            left.op(box, Region.Op.DIFFERENCE)
            if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION) theirs.op(box, Region.Op.UNION)
        }
        // What these draw is not known, so only the picture can tell what is left of the text.
        val through = passing.filter { Region(area).op(it.frame, Region.Op.INTERSECT) }
        for (w in through) {
            over += (if (w.toast) "toast" else if (w.mine) "through" else "foreign") to null
            left.op(w.frame, Region.Op.DIFFERENCE)
        }
        /** A toast will be gone in a moment. */
        fun unsure(by: Pair<String, String?>?) = say("unsure", by).apply { if (through.any { it.toast }) put("moving", true) }
        val order = nodes.indexOf(me)
        for ((i, s) in nodes.withIndex()) {
            val above = if (s.window.id == me.window.id) i > order else s.window.layer > me.window.layer
            if (!above || !s.info.isVisibleToUser || inside(s, me) || inside(me, s) || !Region(area).op(s.bounds, Region.Op.INTERSECT)) continue
            if (s.window.id == me.window.id) { over += "over" to label(s); left.op(s.bounds, Region.Op.DIFFERENCE) }
            if (!s.info.text.isNullOrBlank()) letters(s)?.forEach { if (!it.blank) theirs.op(Rect(it.at).apply { inset(-2, 0) }, Region.Op.UNION) } ?: theirs.op(s.bounds, Region.Op.UNION)
            else if (s.kind !in PLAIN) theirs.op(s.bounds, Region.Op.UNION)
        }
        val on = over.firstOrNull()
        // Some windows forbid pictures. Then only the places are known.
        if (ink == null || ink.flat(Rect().also { me.window.getBoundsInScreen(it) })) return if (left.isEmpty) unsure(on) else say("no")
        if (size(left) >= size(area) * ENOUGH) return if (words && glyphs.isNotEmpty() && ink.steps(left) < NOTHING) say("yes", on ?: ("blank" to null)) else say("no")
        val free = Region(area).apply { op(theirs, Region.Op.DIFFERENCE) }
        // Everything there belongs to what lies on top, or may.
        if (size(free) < size(area) * ENOUGH) return unsure(on)
        if (ink.steps(free) < NOTHING) return say("yes", on)
        // Something shows through. It is our text if there is something where its letters are and nothing where its spaces are.
        val drawn = glyphs.count { ink.steps(it) >= CLEAR }
        val gaps = spots.filter { it.blank && it.at.width() > 8 }.map { Rect(it.at).apply { inset(2, 0) } }.ifEmpty { ends(glyphs) }
        return if (glyphs.isNotEmpty() && drawn >= glyphs.size * MOST && gaps.isNotEmpty() && gaps.all { ink.steps(it) < NOTHING }) say("no") else unsure(on)
    }

    /** The places right before the first and after the last letter. */
    private fun ends(glyphs: List<Rect>): List<Rect> {
        val first = glyphs.firstOrNull() ?: return emptyList()
        val last = glyphs.last()
        val wide = first.height() / 4
        return listOf(Rect(first.left - wide - 2, first.top, first.left - 2, first.bottom), Rect(last.right + 2, last.top, last.right + wide + 2, last.bottom))
    }

    private fun size(r: Region): Int {
        var sum = 0
        val parts = RegionIterator(r)
        val one = Rect()
        while (parts.next(one)) sum += one.width() * one.height()
        return sum
    }

    private fun touchable(w: AccessibilityWindowInfo): Region =
        if (Build.VERSION.SDK_INT >= 33) Region().also { w.getRegionInScreen(it) }
        else Region(Rect().also { w.getBoundsInScreen(it) })

    private fun windowCause(w: AccessibilityWindowInfo) = when {
        w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD -> "keyboard"
        w.type == AccessibilityWindowInfo.TYPE_SYSTEM -> "systemWindow"
        else -> "window"
    }

    private fun called(s: Seen) = s.kind + (s.info.viewIdResourceName?.let { " id=\"${it.substringAfter(":id/")}\"" } ?: "")
    private fun label(s: Seen) = called(s) + (s.info.text?.let { " \"${cut(it.toString(), MOST_LABEL)}\"" } ?: "")

    /** How much to send of what comes after a cut. */
    private var spare = 0
    /** Only the tool knows the secrets, so nobody can tell here whether the cut goes through one. It is marked, and some more is sent. The tool hides the secrets first, and drops the rest then. See dropRest in src/core/secrets.ts. */
    private fun cut(text: String, most: Int): String {
        if (text.length <= most) return text
        val (head, rest) = listOf(text.take(most), text.drop(most).take(spare)).map { it.replace(CUT, ' ').replace(END, ' ') }
        return if (rest.isEmpty()) head else "$head$CUT$rest$END"
    }

    private fun blocked(by: String) = JSONObject().put("kind", "blocked").put("by", by)

    /** Sends only the reason, not a message. Same as Told in src/core/types.ts. */
    private fun told(kind: String, cause: String, what: String? = null) = JSONObject().put("kind", kind).put("cause", cause).put("what", what)

    /**
     * Brings an element into view. If it is in view already, something fixed may lie over it, so it is moved to the middle of the box that scrolls, with a finger as a person would.
     * If that does not work either, nothing is reported. The engine reads the screen again and sees for itself.
     */
    private fun reveal(key: String): JSONObject {
        val me = read().firstOrNull { it.key == key } ?: return JSONObject()
        if (me.info.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SHOW_ON_SCREEN.id)) return JSONObject()
        val box = generateSequence(me.parent) { it.parent }.firstOrNull { it.info.isScrollable && it.info.isVisibleToUser } ?: return JSONObject()
        val sideways = box.kind.startsWith("Horizontal") || box.info.collectionInfo?.let { it.rowCount == 1 && it.columnCount > 1 } == true
        // A finger on the keyboard would write something.
        val free = Rect(box.bounds).apply { for (k in keyboards()) if (k.top > top) bottom = minOf(bottom, k.top) }
        val (from, to) = if (sideways) free.centerX() to me.bounds.centerX() else free.centerY() to me.bounds.centerY()
        val way = if (to > from) AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_BACKWARD
        if (from == to || way !in box.info.actionList) return JSONObject()
        val most = (if (sideways) free.width() else free.height()) / 2 - 1
        val half = ((to - from) / 2).coerceIn(-most, most)
        return if (sideways) swipe(from + half, free.centerY(), from - half, free.centerY()) else swipe(free.centerX(), from + half, free.centerX(), from - half)
    }

    /** Types only if the focus is in this field. */
    private fun setText(key: String, text: String): JSONObject {
        val field = read().firstOrNull { it.key == key } ?: return told("blocked", "gone")
        val node = field.info
        if (!node.isFocused) return told("blocked", "elsewhere", ui.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.className?.toString()?.substringAfterLast('.'))
        val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }
        check(node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) { "the device refused the text" }
        val held = settledText(field, text) ?: return JSONObject().put("kind", "yes")
        // Of a password, only its length is told, and only if some of it is missing.
        return JSONObject().put("kind", "yes").apply { if (!node.isPassword) put("got", held) else if (held.length != text.length) put("got", "\u2022".repeat(held.length)) }
    }

    /**
     * What the field holds after a text was set. null: the field is gone, as with a code that is sent as soon as it is complete.
     * A View has the text at once. Compose writes it into the field when it draws the next frame, so right after that the field may still hold what was there before.
     * Fields may also cut a text off or write it another way, and then the text never comes. So the answer counts once it stays the same. A busy app takes longer to draw, but it takes as long to answer.
     */
    private fun settledText(field: Seen, text: String): String? {
        val node = field.info
        var last: String? = null
        var same = 0
        while (same < SAME_TEXT) {
            if (last != null) SystemClock.sleep(FRAME_MS)
            if (!renew(field)) return null
            val now = if (node.isShowingHintText) "" else node.text?.toString().orEmpty()
            if (if (node.isPassword) now.length == text.length else now == text) return now
            same = if (now == last) same + 1 else 1
            last = now
        }
        return last
    }

    private fun touch(action: Int, x: Float, y: Float, down: Long, at: Long) {
        val e = MotionEvent.obtain(down, at, action, x, y, 0).apply { source = InputDevice.SOURCE_TOUCHSCREEN }
        try { check(ui.injectInputEvent(e, true)) { "the device refused the touch" } } finally { e.recycle() }
    }

    /** Checks and taps in one go. Does not tap if something is in the way. */
    private fun press(target: String, x: Int, y: Int, holdMs: Long): JSONObject {
        val nodes = read()
        val answer = receives(nodes, target, x, y)
        if (answer.getString("kind") == "blocked") return answer
        val me = nodes.first { it.key == target }
        val button = pressed(me)
        lastRevision = -1
        val down = SystemClock.uptimeMillis()
        synchronized(lock) {
            clicked.clear()
            tappedAt = down
            actedAt = down
            expected = button?.let { b -> nodes.filter { inside(it, b) }.let { all -> Expected(all.map { it.key }.toSet(), looks(b), b.info.className?.toString(), all.mapNotNull { it.info.text?.toString() }) } }
        }
        val stays = watch(nodes, me, x, y)
        touch(MotionEvent.ACTION_DOWN, x.toFloat(), y.toFloat(), down, down)
        // Reading the screen takes a while, and a list may have moved on since. A click only happens when the finger is lifted, so there is still time to take it back.
        if (!stays()) {
            touch(MotionEvent.ACTION_CANCEL, x.toFloat(), y.toFloat(), down, SystemClock.uptimeMillis())
            return told("blocked", "changed")
        }
        if (holdMs > 0) SystemClock.sleep(holdMs) // The length of the long press itself.
        touch(MotionEvent.ACTION_UP, x.toFloat(), y.toFloat(), down, SystemClock.uptimeMillis())
        return if (button == null) answer else afterwards(nodes, button, answer)
    }

    /**
     * Returns a question to ask later: is the element still under the finger, with the same words in it, and has no window come up?
     * Its size may change, since some buttons shrink while they are held down.
     *
     * A list that has been told of new rows draws them up to a frame later. Until then every row looks as before, but Android drops a tap on it.
     * Meanwhile the list does not say at which place its rows are. That is asked last, since nothing after it can be known before the finger is lifted.
     */
    private fun watch(nodes: List<Seen>, me: Seen, x: Int, y: Int): () -> Boolean {
        fun words(s: Seen) = s.info.text?.toString() to s.info.contentDescription?.toString()
        val rows = generateSequence(me) { it.parent }.filter { it.info.collectionItemInfo != null }.toList()
        val were = (nodes.filter { it !== me && inside(it, me) && words(it) != null to null }.take(MOST_WATCHED) + me + rows.filter { it !== me }).map { it to words(it) }
        val windows = lastWindows.map { it.id }.toSet()
        return {
            ui.windows.all { it.id in windows } && were.all { (s, was) -> renew(s) && words(s) == was && (s !in rows || s.info.collectionItemInfo != null) } && Rect().also { me.info.getBoundsInScreen(it) }.contains(x, y)
        }
    }

    /**
     * Android Views say when they have been clicked, so after the tap there may be more to tell than before it.
     * Silence only means something if elements like this one have said it before, and if this one is still there: a View that its own click removes or hides says nothing.
     */
    private fun afterwards(nodes: List<Seen>, button: Seen, answer: JSONObject): JSONObject {
        val sure = answer.getString("kind") == "yes"
        val keys = expected!!.keys
        val kind = expected!!.kind
        val tells = synchronized(lock) { kind in telling }
        // Nothing seemed to be in the way, and nothing more can be found out.
        if (sure && !tells) return answer
        // The app answers this on the same thread that handles taps. So it has handled ours by the time the answer is here, and only the news of it may still be on its way.
        var there = renew(button)
        if (sure && !there) {
            // Its own click may have taken it away. But if there is one just like it, the app has drawn it anew, and Android drops a tap that this happens to.
            val name = words(nodes)[button.key]
            val anew = read().let { now -> val all = words(now); now.any { it.kind == button.kind && all[it.key] == name } }
            return if (!anew || news(keys)) answer else told("unknown", "redrawn")
        }
        var own = news(keys)
        if (!own && there && (tells || synchronized(lock) { clicked.isNotEmpty() })) {
            // Android asks the app about an element before it passes the news on. If the click keeps the app busy, that takes as long as this answer.
            there = renew(button)
            own = news(keys)
        }
        synchronized(lock) {
            if (own) return JSONObject().put("kind", "yes")
            if (!there || null in clicked) return answer
            clicked.firstOrNull()?.let { key -> return told("missed", "tookIt", nodes.firstOrNull { it.key == key }?.let(::label)) }
            // With nothing in the way, it may be a button that handles touches in its own way. Then this is worth a note, but it is no failure.
            return if (!tells) answer else if (sure) told("unknown", "silent") else told("missed", "neverClicked", answer.optString("what"))
        }
    }

    /** Waits for the news that one of these was clicked. */
    private fun news(keys: Set<String>): Boolean = synchronized(lock) {
        val deadline = SystemClock.uptimeMillis() + NEWS_MS
        while (clicked.none { it in keys }) {
            val left = deadline - SystemClock.uptimeMillis()
            if (left <= 0 && arriving == 0) break
            lock.wait(if (left > 0) left else 100)
        }
        clicked.any { it in keys }
    }

    /** The class of an element and of everything around it. Elements made with the same toolkit in the same way look alike. */
    private fun looks(s: Seen) = "${s.info.className} in ${generateSequence(s.parent) { it.parent }.map { it.info.className?.toString().orEmpty() }.toSortedSet()}"

    private fun swipe(x1: Int, y1: Int, x2: Int, y2: Int): JSONObject {
        val down = SystemClock.uptimeMillis()
        val steps = 12
        touch(MotionEvent.ACTION_DOWN, x1.toFloat(), y1.toFloat(), down, down)
        for (i in 1..steps) {
            SystemClock.sleep(FRAME_MS) // How long the finger moves.
            val k = i.toFloat() / steps
            touch(MotionEvent.ACTION_MOVE, x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, down, SystemClock.uptimeMillis())
        }
        // If the finger rests for more than 40ms before it lifts, Android takes the speed as 0 and does not fling.
        SystemClock.sleep(60)
        touch(MotionEvent.ACTION_UP, x2.toFloat(), y2.toFloat(), down, SystemClock.uptimeMillis())
        return JSONObject()
    }

    private fun key(code: Int): JSONObject { key(code) { true }; return JSONObject() }

    /** Sends the Back key to the app. As long as the keyboard is up, the keyboard would take it. Then the app gets nothing, and the answer says so. */
    private fun back(): JSONObject {
        fun up() = ui.windows.any(::isKeyboard) && keyboardUp(ui)
        val at = SystemClock.uptimeMillis()
        // It may come up just now, so ask once more while the key is down.
        if (up() || !key(KeyEvent.KEYCODE_BACK) { !up() }) return told("blocked", "keyboard")
        actedAt = at
        return JSONObject()
    }

    /** go: asked while the key is down. If not, the key is called off. */
    private fun key(code: Int, go: () -> Boolean): Boolean {
        val down = SystemClock.uptimeMillis()
        // Without a time, Android takes the key for an old one and drops it.
        fun send(action: Int, flags: Int) = ui.injectInputEvent(KeyEvent(down, SystemClock.uptimeMillis(), action, code, 0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, flags), true)
        check(send(KeyEvent.ACTION_DOWN, 0)) { "the device refused the key" }
        val meant = go()
        // If the key closes the window that takes it, Android says that this did not work, although it did.
        send(KeyEvent.ACTION_UP, if (meant) 0 else KeyEvent.FLAG_CANCELED)
        return meant
    }

    /**
     * Paints over the areas to hide before compressing. A picture without them hidden never leaves the device.
     * Neither do other apps: the status bar with its notifications, and the keyboard, which suggests words that its owner has typed before.
     */
    private fun screenshot(mask: JSONArray): JSONObject {
        val keys = (0 until mask.length()).map { mask.getString(it) }.toSet()
        val before = read(keys.isNotEmpty()).filter { it.key in keys }
        if (gone || other != null) return JSONObject().putOpt("other", other)
        val raw = ui.takeScreenshot() ?: throw IllegalStateException("the screen could not be captured")
        val bitmap = raw.copy(Bitmap.Config.ARGB_8888, true)
        val canvas = Canvas(bitmap)
        val black = Paint().apply { color = Color.BLACK }
        // It may have moved while the picture was taken. Hide the places before and after, and everything in between.
        val after = read(keys.isNotEmpty()).filter { it.key in keys }.associate { it.key to it.bounds }
        if (gone || other != null) return JSONObject().putOpt("other", other)
        for (w in lastWindows) if (w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD || (w.type == AccessibilityWindowInfo.TYPE_SYSTEM && w.root?.packageName == "com.android.systemui") || w.id in filling) canvas.drawRect(Rect().also { w.getBoundsInScreen(it) }, black)
        for (s in before) canvas.drawRect(Rect(s.bounds).apply { after[s.key]?.let { union(it) } }, black)
        val bytes = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        return JSONObject().put("png", Base64.encodeToString(bytes, Base64.NO_WRAP))
    }
}
