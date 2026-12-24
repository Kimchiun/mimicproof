package dev.mimicproof.agent

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.UiAutomation
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Region
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Base64
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

private const val FRAME_MS = 17L

class Screen(private val ui: UiAutomation) {
    /** The result of reading the screen once. What comes later in the list is drawn on top. */
    private class Seen(val key: String, val parent: Seen?, val info: AccessibilityNodeInfo, val bounds: Rect, val window: AccessibilityWindowInfo) {
        val depth: Int = (parent?.depth ?: -1) + 1
    }

    private val lock = Object()
    private var revision = 1L
    private var lastPrint = 0
    private var lastRevision = -1L
    private var lastReadAt = 0L
    private var lastWindows: List<AccessibilityWindowInfo> = emptyList()
    /** Each element and the text it had on the screen the engine saw last. */
    private var shown: Map<String, String> = emptyMap()
    private val service: AccessibilityServiceInfo

    init {
        service = ui.serviceInfo.apply {
            flags = flags or AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS or
                AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS or AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
        }
        ui.serviceInfo = service
        ui.setOnAccessibilityEventListener { bump() }
    }

    private fun bump() = synchronized(lock) { revision++; lock.notifyAll() }

    fun handle(method: String, p: JSONObject): Any = when (method) {
        "snapshot" -> snapshot(p.optLong("settleMs", 0))
        "waitForChange" -> JSONObject().put("changed", waitForChange(p.getLong("since"), p.getLong("timeoutMs")))
        "reveal" -> acting { act(p.getString("node"), AccessibilityNodeInfo.AccessibilityAction.ACTION_SHOW_ON_SCREEN.id) }
        "setText" -> acting { setText(p.getString("node"), p.getString("text")) }
        "press" -> press(p.getString("node"), p.getInt("x"), p.getInt("y"), p.optLong("holdMs", 0))
        "swipe" -> acting { swipe(p.getInt("x1"), p.getInt("y1"), p.getInt("x2"), p.getInt("y2")) }
        "key" -> acting { key(p.getInt("code")) }
        "screenshot" -> screenshot(p.getJSONArray("mask"))
        else -> throw IllegalArgumentException("unknown request: $method")
    }

    /** A screen read before an action is no proof that the screen has settled. */
    private fun <T> acting(f: () -> T): T { lastRevision = -1; return f() }

    private fun read(): List<Seen> {
        // To tell two frames of an animation apart, the time between reads has to be longer than one frame.
        val early = lastReadAt + FRAME_MS - SystemClock.uptimeMillis()
        if (early > 0) SystemClock.sleep(early)
        // If only the position changes, no event arrives and the system returns old values. Clear them before every read.
        if (Build.VERSION.SDK_INT >= 34) ui.clearCache() else ui.serviceInfo = service
        val out = ArrayList<Seen>()
        val windows = ui.windows.sortedBy { it.layer }
        lastWindows = windows
        for (w in windows) {
            val root = w.root ?: continue
            visit(root, null, w, out)
        }
        lastReadAt = SystemClock.uptimeMillis()
        return out
    }

    private fun visit(n: AccessibilityNodeInfo, parent: Seen?, w: AccessibilityWindowInfo, out: MutableList<Seen>) {
        val b = Rect().also { n.getBoundsInScreen(it) }
        // The same View keeps the same key across snapshots.
        val seen = Seen("w${w.id}:${n.hashCode()}", parent, n, b, w)
        out += seen
        val kids = (0 until n.childCount).mapNotNull { n.getChild(it) }
        for (c in kids.sortedBy { it.drawingOrder }) visit(c, seen, w, out)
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
        val view = Rect(0, 0, 0, 0)
        for (s in nodes) if (s.window.type == AccessibilityWindowInfo.TYPE_APPLICATION) view.union(s.bounds)
        val list = JSONArray()
        // The status bar and keyboard are not part of the test. They are only used to see whether they block touches.
        for ((i, s) in nodes.withIndex()) if (s.window.type == AccessibilityWindowInfo.TYPE_APPLICATION) list.put(json(s, i, nodes))
        // What the keyboard covers counts as outside the screen. That way the engine scrolls the elements under it up.
        for (w in lastWindows) if (w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD) {
            val keyboard = Rect().also { w.getBoundsInScreen(it) }
            if (!keyboard.isEmpty && keyboard.top > view.top) view.bottom = minOf(view.bottom, keyboard.top)
        }
        return JSONObject().put("revision", at).put("settled", settled).put("width", view.right).put("height", view.bottom).put("nodes", list)
    }

    private fun json(s: Seen, index: Int, all: List<Seen>): JSONObject {
        val n = s.info
        val cls = n.className?.toString().orEmpty().substringAfterLast('.')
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
            cls.contains("RecyclerView") || cls.contains("ListView") -> "list"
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
            }
            .put("secure", n.isPassword).put("enabled", n.isEnabled && pressed(s)?.info?.isEnabled != false).put("editable", n.isEditable)
            .put("visible", if (n.isVisibleToUser) !s.bounds.isEmpty else scrolledAway(s))
            .put("bounds", JSONObject().put("x", s.bounds.left).put("y", s.bounds.top).put("width", s.bounds.width()).put("height", s.bounds.height()))
    }

    /** The element that reacts when this one is tapped. Tapping a text makes the button around it react. */
    private fun pressed(s: Seen): Seen? = generateSequence(s) { it.parent }.firstOrNull { it.info.isClickable }

    /** A group that can be tapped takes the text inside it as its name. */
    private fun inner(s: Seen, index: Int, all: List<Seen>): String? =
        all.subList(index + 1, all.size).takeWhile { it.depth > s.depth }.mapNotNull { it.info.contentDescription ?: it.info.text }
            .joinToString(" ").takeIf { it.isNotBlank() }

    /** Elements that scrolling would bring up. Hidden Views are not in the accessibility tree at all. */
    private fun scrolledAway(s: Seen) = generateSequence(s.parent) { it.parent }.any { it.info.isScrollable && it.info.isVisibleToUser }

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
    private fun receives(target: String, x: Int, y: Int): JSONObject {
        val nodes = read()
        val me = nodes.firstOrNull { it.key == target } ?: return told("blocked", "gone")
        // In lists that recycle, the same View may turn into another item.
        if (words(nodes)[target].orEmpty() != shown[target].orEmpty()) return told("blocked", "changed")
        for (w in lastWindows.asReversed()) {
            if (w.id == me.window.id) break
            if (touchable(w).contains(x, y)) return told("blocked", windowCause(w), w.title?.toString())
        }
        fun inside(a: Seen, b: Seen) = generateSequence(a) { it.parent }.any { it === b }
        var doubt: Seen? = null
        for (s in nodes.asReversed()) {
            if (s.window.id != me.window.id || !s.info.isVisibleToUser || !s.bounds.contains(x, y)) continue
            // If it reaches target itself, something inside it or a group around it, nothing is on top.
            if (inside(s, me) || inside(me, s)) break
            if (consumes(s.info)) return blocked(label(s))
            if (doubt == null) doubt = s
        }
        val d = doubt ?: return JSONObject().put("kind", "yes")
        return told("unknown", "maybeOver", label(d))
    }

    private fun consumes(n: AccessibilityNodeInfo) =
        n.isClickable || n.isLongClickable || n.isContextClickable || n.isScrollable || n.isEditable

    private fun touchable(w: AccessibilityWindowInfo): Region =
        if (Build.VERSION.SDK_INT >= 33) Region().also { w.getRegionInScreen(it) }
        else Region(Rect().also { w.getBoundsInScreen(it) })

    private fun windowCause(w: AccessibilityWindowInfo) = when {
        w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD -> "keyboard"
        w.type == AccessibilityWindowInfo.TYPE_SYSTEM -> "systemWindow"
        else -> "window"
    }

    private fun label(s: Seen) = s.info.className?.toString().orEmpty().substringAfterLast('.') +
        (s.info.viewIdResourceName?.let { " id=\"${it.substringAfter(":id/")}\"" } ?: "") + (s.info.text?.let { " \"${it.take(40)}\"" } ?: "")

    private fun blocked(by: String) = JSONObject().put("kind", "blocked").put("by", by)

    /** Sends only the reason, not a message. Same as Told in src/core/types.ts. */
    private fun told(kind: String, cause: String, what: String? = null) = JSONObject().put("kind", kind).put("cause", cause).put("what", what)

    private fun act(key: String, action: Int, args: Bundle? = null): JSONObject {
        val node = read().firstOrNull { it.key == key } ?: throw IllegalStateException("the element is gone")
        check(node.info.performAction(action, args)) { "the device refused the action" }
        return JSONObject()
    }

    /** Types only if the focus is in this field. */
    private fun setText(key: String, text: String): JSONObject {
        val node = read().firstOrNull { it.key == key }?.info ?: return told("blocked", "gone")
        if (!node.isFocused) return told("blocked", "elsewhere", ui.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.className?.toString()?.substringAfterLast('.'))
        val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }
        check(node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) { "the device refused the text" }
        return JSONObject().put("kind", "yes")
    }

    private fun touch(action: Int, x: Float, y: Float, down: Long, at: Long) {
        val e = MotionEvent.obtain(down, at, action, x, y, 0).apply { source = InputDevice.SOURCE_TOUCHSCREEN }
        try { check(ui.injectInputEvent(e, true)) { "the device refused the touch" } } finally { e.recycle() }
    }

    /** Checks and taps in one go. Does not tap if something is in the way. */
    private fun press(target: String, x: Int, y: Int, holdMs: Long): JSONObject {
        val answer = receives(target, x, y)
        if (answer.getString("kind") == "blocked") return answer
        lastRevision = -1
        val down = SystemClock.uptimeMillis()
        touch(MotionEvent.ACTION_DOWN, x.toFloat(), y.toFloat(), down, down)
        if (holdMs > 0) SystemClock.sleep(holdMs) // The length of the long press itself.
        touch(MotionEvent.ACTION_UP, x.toFloat(), y.toFloat(), down, SystemClock.uptimeMillis())
        return answer
    }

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

    private fun key(code: Int): JSONObject {
        for (a in intArrayOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP)) check(ui.injectInputEvent(KeyEvent(a, code), true)) { "the device refused the key" }
        return JSONObject()
    }

    /** Paints over the areas to hide before compressing. A picture without them hidden never leaves the device. */
    private fun screenshot(mask: JSONArray): JSONObject {
        val keys = (0 until mask.length()).map { mask.getString(it) }.toSet()
        val before = read().filter { it.key in keys }
        val raw = ui.takeScreenshot() ?: throw IllegalStateException("the screen could not be captured")
        val bitmap = raw.copy(Bitmap.Config.ARGB_8888, true)
        val canvas = Canvas(bitmap)
        val black = Paint().apply { color = Color.BLACK }
        // It may have moved while the picture was taken. Hide the places before and after, and everything in between.
        val after = read().filter { it.key in keys }.associate { it.key to it.bounds }
        for (s in before) canvas.drawRect(Rect(s.bounds).apply { after[s.key]?.let { union(it) } }, black)
        val bytes = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        return JSONObject().put("png", Base64.encodeToString(bytes, Base64.NO_WRAP))
    }
}
