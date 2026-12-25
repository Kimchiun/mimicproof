package dev.mimicproof.lab

import android.app.AlertDialog
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.inputmethod.InputMethodManager
import android.widget.ArrayAdapter
import android.widget.AutoCompleteTextView
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback

/** Screens on which the keyboard is in the way. The window stays as it is, so the keyboard covers a part of it. The button comes when the keyboard has had time to come up. */
class Keyboard(private val app: MainActivity, private val slot: FrameLayout) {
    private val keyboard = app.getSystemService(InputMethodManager::class.java)
    private fun pay() = button("Pay") { app.hit("pay") }
    private fun button(s: String, tapped: () -> Unit) = Button(app).apply { text = s; isAllCaps = false; setOnClickListener { tapped() } }
    private fun low(v: View) = slot.addView(v, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
    private fun later(f: () -> Unit) { slot.postDelayed({ f(); app.note("ready covered") }, 1_200) }
    private fun again() { Toast.makeText(app, "Press back again to quit", Toast.LENGTH_SHORT).show() }
    private fun <T : EditText> up(field: T, parent: FrameLayout = slot): T = field.apply {
        hint = "Memo"
        if (this.parent == null) parent.addView(this, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.TOP))
        requestFocus()
        post { keyboard.showSoftInput(this, 0) }
    }

    fun show(screen: String) { when (screen) {
        "keyboard" -> { up(EditText(app)); later { low(pay()) } }
        // The keyboard comes back as soon as it is gone.
        "keyboardAgain" -> { val field = up(EditText(app)); later { low(pay()) }; fun back() { keyboard.showSoftInput(field, 0); field.postDelayed(::back, 50) }; field.postDelayed(::back, 1_000) }
        // The app gets Back, but only asks for a second one. Many apps in Korea do so.
        "keyboardQuit" -> {
            up(EditText(app))
            app.onBackPressedDispatcher.addCallback(app, object : OnBackPressedCallback(true) { override fun handleOnBackPressed() { app.hit("back"); again() } })
            later { low(pay()) }
        }
        // The same, but the field gets the key before the keyboard does, which stays up. Nothing else on the screen changes.
        "keyboardKeeps" -> {
            up(object : EditText(app) {
                override fun onKeyPreIme(code: Int, e: KeyEvent): Boolean { if (code != KeyEvent.KEYCODE_BACK) return super.onKeyPreIme(code, e); if (e.action == KeyEvent.ACTION_UP && !e.isCanceled) { app.note("took back"); again() }; return true }
            })
            later { low(pay()) }
        }
        // The app closes the keyboard by itself and takes Back as its own.
        "keyboardLeaves" -> {
            up(object : EditText(app) {
                override fun onKeyPreIme(code: Int, e: KeyEvent): Boolean {
                    if (code != KeyEvent.KEYCODE_BACK) return super.onKeyPreIme(code, e)
                    if (e.action == KeyEvent.ACTION_UP) { app.note("left"); keyboard.hideSoftInputFromWindow(windowToken, 0); app.finish() }
                    return true
                }
            })
            later { low(pay()) }
        }
        // There is a long page around the button, so it can be scrolled up.
        "keyboardScroll" -> {
            val page = LinearLayout(app).apply { orientation = LinearLayout.VERTICAL }
            slot.addView(ScrollView(app).apply { addView(page) }, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            val field = EditText(app)
            page.addView(field, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            up(field)
            later { page.addView(View(app), LinearLayout.LayoutParams(1, app.dp(480))); page.addView(pay()); page.addView(View(app), LinearLayout.LayoutParams(1, app.dp(1_500))) }
        }
        // The first Back only closes the list under the field.
        "keyboardList" -> {
            up(AutoCompleteTextView(app).apply { threshold = 1; setAdapter(ArrayAdapter(app, android.R.layout.simple_list_item_1, listOf("Apple", "Apple pie"))); postDelayed({ setText("Ap"); showDropDown() }, 800) })
            later { low(pay()) }
        }
        "keyboardField" -> { up(EditText(app)); later { low(EditText(app).apply { hint = "Address"; minimumWidth = app.dp(200) }) } }
        // Back closes the dialog, but not while the keyboard is up.
        "keyboardDialog" -> {
            val field = EditText(app).apply { hint = "Memo" }
            AlertDialog.Builder(app).setView(field).setOnCancelListener { app.hit("back") }.create().apply {
                window!!.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE)
                show()
            }
            field.requestFocus()
        }
    } }
}
