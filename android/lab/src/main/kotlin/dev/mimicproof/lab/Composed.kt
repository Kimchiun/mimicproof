package dev.mimicproof.lab

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/** The same situations made with Compose. */
@Composable
fun Composed(screen: String, ready: Long, hit: (String) -> Unit, note: (String) -> Unit) {
    var on by remember { mutableStateOf(screen != "composeDisabled" && screen != "composeDisabledThenOn") }
    if (screen == "composeDisabledThenOn") LaunchedEffect(Unit) { delay(ready); on = true; note("ready enabled") }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        if (screen == "composeGroupDisabled") Column(Modifier.background(Color.LightGray).clickable(enabled = false) { hit("pay") }.padding(24.dp)) { Text("Pay"); Text("$4.50") }
        else Button(onClick = { hit("pay") }, enabled = on) { Text("Pay") }
        if (screen == "composeVeil") Box(Modifier.fillMaxSize().background(Color(0x8C000000)).clickable { hit("veil") }) { Text("Loading", color = Color.White) }
        // It takes every tap, but says nothing about that to anyone.
        if (screen == "composeGlass") Box(Modifier.fillMaxSize().pointerInput(Unit) { awaitEachGesture { awaitFirstDown().consume(); hit("glass") } })
    }
}
