package dev.mimicproof.lab

import android.graphics.Color
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.CheckBox
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/** Messages that go away by themselves. The app writes down when each toast is on the screen, by the clock that Android gives to events, too. */
class Toasted(private val app: MainActivity, private val slot: FrameLayout, private val ready: Long) {
    private fun at(gravity: Int = Gravity.CENTER) = FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, gravity)
    private fun text(s: String) = TextView(app).apply { text = s; textSize = 20f; setTextColor(Color.BLACK) }
    /** Tapping it brings up other words. */
    private fun next() = slot.addView(Button(app).apply { text = "Next"; isAllCaps = false; setOnClickListener { app.note("next up=${SystemClock.uptimeMillis()}"); slot.addView(text("Page two"), at(Gravity.TOP)) } }, at())

    private fun toast(words: String, long: Boolean = false, look: View? = null) = Toast.makeText(app, words, if (long) Toast.LENGTH_LONG else Toast.LENGTH_SHORT).also { t ->
        if (look != null) t.view = look
        t.view?.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(v: View) = app.note("toast up=${SystemClock.uptimeMillis()}")
            override fun onViewDetachedFromWindow(v: View) = app.note("toast gone")
        })
        t.show()
    }

    fun show(screen: String) {
        when (screen) {
            "toastSaved" -> toast("Order saved")
            "toastFailed" -> toast("Order not saved", true)
            // It is over by the time the message comes up.
            "toastThenMessage" -> { toast("Order saved"); slot.postDelayed({ slot.addView(text("Order complete"), at()) }, 3_000) }
            // An app may make its own look for it, with more than one text.
            "toastOwn" -> toast("", look = LinearLayout(app).apply { setBackgroundColor(Color.DKGRAY); addView(text("Could not save.")); addView(text("Try again")) })
            // The second one pushes the first one away.
            "toastTwice" -> { toast("First note"); slot.postDelayed({ toast("Second note") }, 700) }
            "toastBefore" -> { toast("Order not saved", true); next() }
            // It comes by itself, some time after the button is there.
            "toastLater" -> { next(); slot.postDelayed({ toast("Order not saved", true) }, ready) }
            "toastOver" -> { slot.addView(text("Order complete"), at(Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = app.dp(64) }); toast("Order saved, and we will send you a message soon", true) }
            // Every tap fails, and says so again.
            "toastAgain" -> slot.addView(Button(app).apply { text = "Save"; isAllCaps = false; setOnClickListener { app.hit("save"); toast("Order not saved", true) } }, at())
            // It is still there from before, and is over right after the app has taken the choice back.
            "toastGoing" -> {
                val old = toast("Order saved", true)
                slot.addView(CheckBox(app).apply { text = "Gift wrap"; setOnClickListener { app.hit("box"); postDelayed({ isChecked = false; postDelayed({ old.cancel() }, 200) }, 400) } }, at())
            }
            // The error was on the page. It goes away, and the same words come up as a toast.
            "toastInstead", "toastInsteadDot", "toastInsteadSign", "toastInsteadBin" -> {
                val error = text("Order not saved")
                slot.addView(error, at(Gravity.TOP)); slot.addView(text("Cart"), at(Gravity.BOTTOM))
                slot.addView(Button(app).apply { text = "Save"; isAllCaps = false; setOnClickListener { slot.removeView(error); toast(when (screen) { "toastInsteadDot" -> "Order not saved."; "toastInsteadSign" -> "\u26a0\ufe0f Order not saved"; "toastInsteadBin" -> "\uD83D\uDDD1\ufe0f Order not saved"; else -> "Order not saved" }, true) } }, at())
            }
            // Each toast names the product, in a line of its own.
            "toastRemoved" -> {
                val list = LinearLayout(app).apply { orientation = LinearLayout.VERTICAL }
                fun say(done: String) = toast("", true, LinearLayout(app).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.DKGRAY); addView(text("Apple")); addView(text(done)) })
                fun put(s: String, f: () -> Unit) = Button(app).apply { text = s; isAllCaps = false; setOnClickListener { f() } }
                val row = text("Apple")
                list.addView(text("Cart")); list.addView(text("Pear"))
                list.addView(put("Add") { list.addView(row); say("Added") })
                list.addView(put("Remove") { list.removeView(row); say("Removed") })
                slot.addView(list, at(Gravity.TOP))
            }
            // Looks like a toast, but the app draws it in its own window. Android sends no news of it.
            "toastLike" -> { val v = text("Order not saved"); slot.addView(v, at(Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL)); slot.postDelayed({ slot.removeView(v) }, 1_500) }
            else -> error("unknown screen: $screen")
        }
    }
}
