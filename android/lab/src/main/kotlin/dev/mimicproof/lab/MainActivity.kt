package dev.mimicproof.lab

import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.animation.LinearInterpolator
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.PopupWindow
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.compose.ui.platform.ComposeView
import androidx.core.widget.doAfterTextChanged
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

/**
 * One screen for each situation in which a button cannot be tapped, or only later. It has no code for the test tools.
 *
 * The app itself writes down what it received, on the screen and in logcat under the tag MPLAB. That record is the truth
 * that the tools are measured against. Every situation begins when "Start" is tapped, so how fast a tool opens the app does not matter.
 *
 * Extras: screen = the situation, t = milliseconds until the screen is ready, run = a mark to find the lines of this run by.
 */
class MainActivity : ComponentActivity() {
    private lateinit var root: FrameLayout
    private lateinit var result: TextView
    private lateinit var slot: FrameLayout
    private var screen = ""
    private var run = ""
    private var ready = 1_500L
    private var began = 0L
    /** What the screen does when a finger comes down. */
    private var down: (() -> Unit)? = null

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        screen = intent.getStringExtra("screen") ?: "plain"
        run = intent.getStringExtra("run").orEmpty()
        ready = intent.getStringExtra("t")?.toLong() ?: 1_500
        root = FrameLayout(this).apply { fitsSystemWindows = true }
        result = text("RESULT NONE", R.id.result)
        slot = FrameLayout(this)
        val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(16), dp(16), dp(16)) }
        column.addView(result)
        column.addView(slot, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        root.addView(column)
        setContentView(root)
        slot.addView(button("Start", R.id.start) { slot.removeAllViews(); began = SystemClock.uptimeMillis(); note("start"); begin() }, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        note("open")
    }

    /** Touches that reach this window, whether or not something reacts to them. */
    override fun dispatchTouchEvent(e: MotionEvent): Boolean {
        if (e.actionMasked == MotionEvent.ACTION_DOWN) { note("down ${e.rawX.toInt()},${e.rawY.toInt()}"); down?.invoke() }
        return super.dispatchTouchEvent(e)
    }

    /** One line for one thing that happened: how long after "Start" it was, and what. */
    fun note(what: String) { Log.i("MPLAB", "run=$run screen=$screen at=${if (began == 0L) -1 else SystemClock.uptimeMillis() - began} $what") }

    /** Something reacted to a tap. */
    fun hit(name: String) { note("hit $name"); result.text = if (name == "pay") "RESULT OK" else "RESULT WRONG $name" }

    private fun later(what: String, f: () -> Unit) = root.postDelayed({ f(); note("ready $what") }, ready)
    fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    private fun text(s: String, id: Int = View.NO_ID) = TextView(this).apply { this.id = id; text = s; textSize = 18f }
    private fun button(s: String, id: Int, onClick: (() -> Unit)?) = Button(this).apply {
        this.id = id
        text = s
        isAllCaps = false
        if (onClick != null) setOnClickListener { onClick() }
    }
    private fun pay(s: String = "Pay", name: String = "pay") = button(s, R.id.pay) { hit(name) }
    private fun put(v: View, gravity: Int = Gravity.CENTER, width: Int = WRAP_CONTENT, height: Int = WRAP_CONTENT) = v.also { slot.addView(it, FrameLayout.LayoutParams(width, height, gravity)) }
    /** Lies over the whole window. */
    private fun over(v: View) = v.also { root.addView(it, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)) }

    private fun veil(color: Int, label: String?) = FrameLayout(this).apply {
        id = R.id.veil
        setBackgroundColor(color)
        setOnClickListener { hit("veil") }
        if (label != null) addView(text(label).apply { setTextColor(Color.WHITE) }, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER_HORIZONTAL or Gravity.TOP))
    }

    private fun group(enabled: Boolean) = LinearLayout(this).apply {
        id = R.id.group
        orientation = LinearLayout.VERTICAL
        setPadding(dp(24), dp(24), dp(24), dp(24))
        setBackgroundColor(if (enabled) Color.rgb(200, 230, 200) else Color.LTGRAY)
        addView(text("Pay"))
        addView(text("$4.50"))
        setOnClickListener { hit("pay") }
        isEnabled = enabled
    }

    private fun begin() {
        when (screen) {
            "plain" -> put(pay())
            // The app takes back what was chosen, as when it could not be saved.
            "boxBack", "boxStays" -> put(CheckBox(this).apply { text = "Gift wrap"; setOnClickListener { hit("box"); if (screen == "boxBack") postDelayed({ isChecked = false; note("ready back") }, 400) } })
            // A quiz that goes on by itself. The answer goes away first, and the text of the next question comes a moment later.
            "boxNext" -> {
                val ask = text("Do you like cats?")
                put(ask, Gravity.TOP)
                put(CheckBox(this).apply { text = "Yes"; setOnClickListener { hit("box"); postDelayed({ isChecked = false; note("ready back"); postDelayed({ ask.text = "Do you like dogs?" }, ready) }, 400) } })
            }
            "late" -> later("shown") { put(pay()) }
            "disabledThenOn" -> { val b = put(pay()); b.isEnabled = false; later("enabled") { b.isEnabled = true } }
            "disabled" -> put(pay()).isEnabled = false
            "veilThenGone" -> { put(pay()); val v = over(veil(SHADE, "Loading")); later("uncovered") { root.removeView(v) } }
            "veil" -> { put(pay()); over(veil(SHADE, "Loading")) }
            // A cover with a long text of its own, and what the test typed before is in the middle of that.
            "wordyVeil" -> { put(pay()); over(text("Please wait, we sign you in with practice-S3cret-word again").apply { setBackgroundColor(Color.WHITE); setOnClickListener { hit("veil") } }) }
            // Nothing can be seen of it, but it takes every tap.
            "clearVeil" -> { put(pay()); over(veil(Color.TRANSPARENT, null)) }
            // Like clearVeil, but Android does not tell anyone that it takes taps.
            "glass" -> { put(pay()); over(View(this)).setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_DOWN) hit("glass"); true } }
            // Lies on top as well but lets every tap through, as a frame for messages does.
            "clearFrame" -> { put(pay()); over(FrameLayout(this)) }
            // It handles touches by itself, so Android never hears of a click.
            "ownTouch" -> put(pay()).setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_UP) hit("pay"); true }
            // It gets smaller while it is held down, as many buttons do.
            "shrinks" -> put(pay()).setOnTouchListener { v, e -> val by = if (e.actionMasked == MotionEvent.ACTION_DOWN) 0.8f else 1f; v.scaleX = by; v.scaleY = by; false }
            // The same as clearFrame, and Android does not report the click, because the button is gone, hidden or the app is busy by then.
            "frameGone" -> { put(button("Pay", R.id.pay) { hit("pay"); slot.removeAllViews() }); over(FrameLayout(this)) }
            "frameHides" -> { lateinit var b: Button; b = button("Pay", R.id.pay) { hit("pay"); b.visibility = View.INVISIBLE }; put(b); over(FrameLayout(this)) }
            "frameBusy" -> { put(button("Pay", R.id.pay) { hit("pay"); root.post { SystemClock.sleep(ready) } }); over(FrameLayout(this)) }
            "dialog" -> { put(pay()); dialog() }
            // The button can be seen beside the dialog. A tap there closes the dialog.
            "dialogBeside" -> { put(pay(), Gravity.TOP); dialog() }
            "popup" -> { put(pay()); popup(true) }
            // A bubble that lets taps through.
            "bubble" -> { put(pay()); popup(false) }
            "moving" -> { val b = put(pay(), Gravity.START or Gravity.CENTER_VERTICAL); b.animate().translationX(dp(220).toFloat()).setDuration(ready).setInterpolator(LinearInterpolator()).withEndAction { note("ready still") } }
            "twins" -> { put(pay(name = "first"), Gravity.TOP); put(pay(), Gravity.BOTTOM) }
            "renamed" -> put(pay("Pay now", "renamed"))
            "below" -> {
                val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                for (i in 1..40) list.addView(text("Line $i"))
                list.addView(pay())
                put(ScrollView(this).apply { addView(list) }, Gravity.TOP, MATCH_PARENT, MATCH_PARENT)
            }
            // The button is on the screen, but a bar at the bottom lies on it until the page is scrolled.
            "bar" -> {
                val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                val page = ScrollView(this).apply { addView(list) }
                put(page, Gravity.TOP, MATCH_PARENT, MATCH_PARENT)
                page.post {
                    list.addView(View(this), LinearLayout.LayoutParams(MATCH_PARENT, page.height - dp(64)))
                    list.addView(pay())
                    list.addView(View(this), LinearLayout.LayoutParams(MATCH_PARENT, dp(400)))
                }
                put(text("3 items in the cart").apply { id = R.id.bar; setBackgroundColor(Color.rgb(220, 220, 255)); gravity = Gravity.CENTER; setOnClickListener { hit("bar") } }, Gravity.BOTTOM, MATCH_PARENT, dp(72))
            }
            "rows" -> rows { names, changed -> for (i in 1..4) root.postDelayed({ names.add(0, "New $i"); changed(); note("ready pushed $i") }, ready * i / 4) }
            // When the finger comes down, the app is busy with news that it then shows: the row is about to move, but looks as before until the next frame.
            "rowsTold" -> rows { names, changed -> down = { down = null; root.post { SystemClock.sleep(150); names.add(0, "New"); changed(); note("told") } } }
            // Its click makes the app draw it anew at once.
            "redraws" -> {
                fun draw() { slot.removeAllViews(); put(button("Pay", R.id.pay) { hit("pay"); root.handler.postAtFrontOfQueue(::draw) }) }
                draw()
            }
            "group" -> put(group(true))
            "groupDisabled" -> put(group(false))
            // It looks ready, but tapping it does nothing yet.
            "deafThenOn" -> { val b = put(button("Pay", R.id.pay, null)); later("listening") { b.setOnClickListener { hit("pay") } } }
            // The code is sent as soon as it is complete, and the field makes room for the next screen.
            "code" -> put(EditText(this).apply { hint = "Code"; doAfterTextChanged { if (it?.length == 4) { note("holds Code \"$it\""); slot.removeAllViews(); put(pay()) } } }, Gravity.TOP, MATCH_PARENT)
            // Nobody can see it, but it works.
            "unseen" -> put(pay()).alpha = 0f
            "composePlain", "composeDisabled", "composeDisabledThenOn", "composeVeil", "composeGlass", "composeGroupDisabled", "composeForm" -> put(ComposeView(this), Gravity.TOP, MATCH_PARENT, MATCH_PARENT).let { (it as ComposeView).setContent { Composed(screen, ready, ::hit, ::note) } }
            "fields" -> Fields(this, slot).show()
            // Android only tells of the rows that are on the screen.
            "long" -> put(RecyclerView(this).apply {
                layoutManager = LinearLayoutManager(this@MainActivity)
                adapter = object : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
                    override fun getItemCount() = 60
                    override fun onCreateViewHolder(parent: ViewGroup, type: Int) = object : RecyclerView.ViewHolder(button("", View.NO_ID, null)) {}
                    override fun onBindViewHolder(h: RecyclerView.ViewHolder, at: Int) { (h.itemView as Button).apply { text = "Row ${at + 1}"; setOnClickListener { hit("row ${at + 1}") } } }
                }
            }, Gravity.TOP, MATCH_PARENT, MATCH_PARENT)
            // Five hundred elements, as a long list made without a RecyclerView has.
            "many" -> {
                val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                for (i in 1..100) list.addView(LinearLayout(this).apply { for (j in 1..4) addView(text("$i.$j ")) })
                put(ScrollView(this).apply { addView(list) }, Gravity.TOP, MATCH_PARENT, MATCH_PARENT)
            }
            // The same, but all of them are on the screen at once.
            "crowd" -> {
                val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                for (i in 1..50) list.addView(LinearLayout(this).apply { for (j in 1..9) addView(text("$i.$j ").apply { textSize = 9f }) })
                put(list, Gravity.TOP, MATCH_PARENT, MATCH_PARENT)
            }
            "crash" -> put(button("Pay", R.id.pay) { note("crashing"); error("Payment module not found") })
            // The same, but it changes a text first. The news of that gets out, and whoever then asks for the text never gets an answer.
            "lateCrash" -> put(button("Pay", R.id.pay) { hit("pay"); error("Payment module not found") })
            // The same, but it is busy first. So whatever asks the app something in the meantime never gets an answer.
            "busyCrash" -> put(button("Pay", R.id.pay) { note("crashing"); SystemClock.sleep(600); error("Payment module not found") })
            // The app does not answer for a while.
            "freeze" -> put(button("Pay", R.id.pay) { hit("pay"); note("freezing"); SystemClock.sleep(ready); note("ready thawed") })
            // Another app of ours comes to the front.
            "leave" -> put(button("Pay", R.id.pay) { hit("pay"); startActivity(packageManager.getLaunchIntentForPackage("dev.mimicproof.shop")) })
            // The other app is busy as soon as its window is up.
            "leaveBusy" -> put(button("Pay", R.id.pay) { hit("pay"); startActivity(packageManager.getLaunchIntentForPackage("dev.mimicproof.shop")!!.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK).putExtra("busy", "7000")) })
            else -> if (screen.startsWith("lazy")) (put(ComposeView(this), Gravity.TOP, MATCH_PARENT, MATCH_PARENT) as ComposeView).setContent { Lazy(this, screen, ready) } else if (screen.startsWith("toast")) Toasted(this, slot, ready).show(screen) else if (screen.startsWith("keyboard")) Keyboard(this, slot).show(screen) else if (screen.startsWith("list")) Listed(this, slot, ready).show(screen) else Seen(this, slot).show(screen)
        }
    }

    private fun dialog() = AlertDialog.Builder(this).setTitle("Notice").setMessage("The shop closes at nine today.\n\nOrders after that are sent tomorrow.")
        .setPositiveButton("Close") { _, _ -> hit("dialogClose") }.setOnCancelListener { hit("dialogOutside") }.show()

    private fun popup(touchable: Boolean) = slot.post {
        val card = text("New: gift wrapping").apply { setBackgroundColor(Color.rgb(255, 240, 180)); gravity = Gravity.CENTER; setOnClickListener { hit("popup") } }
        PopupWindow(card, dp(280), dp(160)).apply { isTouchable = touchable }.showAtLocation(slot, Gravity.CENTER, 0, 0)
        note("popup shown")
    }

    /** Rows that come in at the top push the others down. The Views are used again for other rows. */
    private fun rows(play: (names: MutableList<String>, changed: () -> Unit) -> Unit) {
        val names = (1..30).map { if (it == 5) "Pay" else "Row $it" }.toMutableList()
        val shown = object : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
            override fun getItemCount() = names.size
            override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder = object : RecyclerView.ViewHolder(text("").apply { setPadding(0, dp(12), 0, dp(12)); layoutParams = ViewGroup.LayoutParams(MATCH_PARENT, WRAP_CONTENT) }) {}
            override fun onBindViewHolder(holder: RecyclerView.ViewHolder, at: Int) {
                val name = names[at]
                (holder.itemView as TextView).text = name
                holder.itemView.setOnClickListener { hit(if (name == "Pay") "pay" else name) }
            }
        }
        put(RecyclerView(this).apply { id = R.id.rows; layoutManager = LinearLayoutManager(context); itemAnimator = null; adapter = shown }, Gravity.TOP, MATCH_PARENT, MATCH_PARENT)
        play(names, shown::notifyDataSetChanged)
    }

    private companion object { val SHADE = Color.argb(140, 0, 0, 0) }
}
