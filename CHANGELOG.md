# Changelog

What changed in each version, newest first. MimicProof is in alpha, so test files and settings can still change between versions.

## 0.1.0-alpha.4 (2026-12-26)

### Added

- If the app says that it could not do something, such as "Could not save", and the test goes on and passes, the result now tells which step it was after. This counts if the message goes away again, or if it is still up as an alert or a small window above the page. An error that stays in the text of the page gives no note. If the message is right in this test, the note shows the line that says so, and then it is gone. "10 sent, 0 failed" is no error.
- If a value that the test saves was already on a screen before it was typed, the result says that it may be left from an earlier run, and that the test would pass even if saving were broken. For typed text, it shows lines to add that save another value first, or an example if they might not work in this test. If the test adds something to a list, remove it at the end instead. Then the note is gone. What is typed into a search field does not count. This only works on the web. In an app that does not let you save two values or remove what you have added, the note stays.
- The last line of the output and the top of the report say how many of the passed tests have something to look at in the app, and how many need a change: `9 passed (1 to look at in the app, 2 where the test needs a change)`.
- An AI tool hears of both notes, too. As long as you have not allowed it to read the text of the app, it only hears that the app said that it could not do something, not what it said.
- If a step names a button that is behind a window, and a button in the window only shows this word, the one in the window is taken as before. The result now says so and gives the name to write.

### Changed

- If a row with the text that was just typed comes up in a list and goes away again while a later check is still watching the screen, such as a `notVisible`, that check fails. Before, it passed, sometimes with a note. If the row should go away, put `expect: { notVisible: ... }` before that check. The report shows the line.
- If a check of `checked` or `value` went on without the answer of the server, and no other action comes after it, MimicProof now waits for that answer at the end of the test and looks again. If the app has taken the change back, the test fails at that check. Before, it passed with a note. This takes up to the time limit once for each test if the answer never comes, and the note then says which request it was. A connection that only listens for news does not count. An answer that has begun to arrive gets two seconds to be complete. If another action comes after the check, such as a tap or `open`, there is only the note, as before.
- If everything on the screen is gone after a check of `checked` or `value` has held, the check fails, since the app may have crashed.
- If a check of `value` has held right after typing, and the app then takes the field away or puts a window over it, a note says that nothing has checked what is on the screen now, such as a login page or "Your session has expired". Before, the test passed without a note. This only works on the web, and only if it happens within half a second, or with the answer to a request that was sent by then. If a later check holds, there is no note.
- If the app changes the screen while MimicProof waits for an answer at the end, a note says that nothing of that was checked. A short message such as "Saved" gives no note. Neither does a text that changes while the check itself is still waiting. So at the end, check something that is not there before the answer.
- If an AI tool runs a test, MimicProof does not wait as long for a late answer once the app shows a text with the typed words in it, such as "Hello Kim". Otherwise the time would tell the AI tool which words are on the screen. So a test may pass there and fail when you run it. Your own run is the one that counts.
- After `answer: dismiss`, a check of something that was there before the question watches it for one second. An app that deletes it although the answer was Cancel no longer passes.
- A window under `popups` is closed first if the page has what the step looks for, too. Before, a step could tap the "OK" of a cookie window instead of the one on the page. If only the window has it, or the test has just checked its text, the window stays.
- `text: "${SHOP_PASSWORD}"` now stops the test before it runs, and the message shows the line to write with `env`. Before, these characters were typed as they are, and the login failed.

### Fixed

- If the browser hangs while it starts, another one is started after 30 seconds, and a note says so. Before, the test failed after 90 seconds as if the app had stopped. If the second one hangs as well, the report says that the browser did not start.
- If the next screen shows only a picture behind it in the end, set on `body` or `html`, this no longer counts as an empty page. If there was more on the screen before the last tap, and all of it is gone, the check still fails.
- A check could pass on the page that was there before, although the next page had come already, for example an error page. Now the screen is read again.
- If an answer of the server comes while the screen is being read, a check of `checked` or `value` no longer passes on what was there before that answer.
- The command ends soon after its last line, also if a browser that has hung does not close.
- `mimicproof mcp` could keep running, with one processor core busy, if the AI tool was closed all of a sudden and an error came after that. Now it ends.
- If an app shows a saved value only some time after it has opened, yesterday's value no longer counts as proof that the step before has worked.

### Android

- If a row with the text that was just typed comes up in a list and goes away again, a later check that is still watching the screen fails here, too, also in a list made with Compose. But if the list has more rows than fit on the screen, for example because the keyboard has come up, the row may only be out of view. Then there is a note instead.
- Typing into a field made with Compose could fail as if some of the text were missing, although all of it was there. Now the field is read again before that is said.
- Typing a code no longer fails if the field goes away as soon as the code is complete.
- A toast with a warning sign and nothing but the words of a check counts as those words: "⚠ Order not saved" fails a check that "Order not saved" is not there. Only a trash can or a tick means that something was removed or done.

## 0.1.0-alpha.3 (2026-12-25)

### Added

- `expect: { still: 1 item left }` checks that something is the same as before the last tap, for example that an empty entry is not added to a list. It has to be on the screen right before the tap, and still be there one second after the last answer of the server has come.
- When a check fails, the report also tells what came up after the last tap and went away again, and for how long it was there. If that is the text the check looks for, the report asks whether that is right, and only for "Yes" says to move the step to right after the tap.
- If a value is wrong and the app has said something as well, such as "Could not add it", the report puts both in its headline and asks about both.
- If the server never answers a request, the report says which one: `No answer came from the server: POST /orders`.
- If the last tap opened a new window of the browser, the report says so, and so does the answer to an AI tool. What is in a new window still cannot be handled. Before, the report said that the screen was the same as before and asked you to tap the link by hand.
- If a window is in the way and `popups` has it in other words, the result shows both. If it is not in the list at all, it shows what the window says and what is in the list.
- `choose` on a list that the app draws with ordinary buttons names the button and shows the two `tap` steps to write. Before, it only said that there is no such field.
- If the button of a row may only come up when the mouse is over it, the result says to tap the row first, with the line to write.
- Tests that failed for one reason, such as a password that has changed, are one card in the report.
- `check_setup` in `mimicproof mcp` tells an AI tool whether the environment variables that a login needs have a value, before it starts. It never tells what is in them.
- With `mimicproof ai <app> --env SHOP_EMAIL`, you choose an environment variable that an AI tool may type into any field of that app. When you allow an app, you are also asked about the ones that its tests already type.

### Changed

- Unless you have chosen it, an AI tool can type the value of an environment variable only into a field that asks for a password. Text on a screen could ask it to type something else, such as `DATABASE_URL`, and the app would keep that. Tests that you run yourself are not affected.
- When an AI tool runs `mimicproof test` in a terminal, or when the output goes to another program or a file, text of the screen is left out, as with `look`. The output still has the result of every step, the file and line, and the reason in general words. The report has everything. If you have allowed all text of an app with `mimicproof ai <app>`, the output has it as well. **You may have to change a setting:** a build server is recognized by variables such as `CI`, `TF_BUILD` or `JENKINS_URL`, and people read its output, so nothing is left out there. If yours sets none of them, set `CI=true`.
- `mimicproof ai <app>` can no longer be answered in a terminal that an AI tool has opened, since the AI tool could type the answer itself. It says how to open a window of your own.
- With names only, an AI tool no longer gets the ID of an element that it can find by its name, and its answers no longer tell whether there are notes with text of the app in them.
- An AI tool can no longer find out a password that an app shows by trying one character after the other. Before, `tap: Vq7Zx` was answered with "Similar elements: (hidden value)" only if a password on the screen began with these characters. Now such reasons are looked for in the text of the screen with the passwords already hidden. The terminal and the report still give people the same reasons as before.
- The same goes for what is in a field and for what people have written in an editor. An answer to an AI tool no longer changes when the AI tool happens to write the same words, and it no longer loses its whole reason because of that.
- An app may show an error such as `Unexpected token 'V', "Vq7Zx81kGw"... is not valid JSON`, in which the browser has left a piece of a password. That piece is now hidden wherever the app shows the error: on the screen, in a window and in the console. An AI tool gets none of the text in the quotes, except words that say what went wrong, such as `<!DOCTYPE`. The report of a test that an AI tool has run says so, and shows the command to run it yourself.
- `notVisible` with a `row` gets a note when the row is not on the screen and the element was never in that row. Before, it passed without a word if the text of the row had been anywhere on an earlier screen, so nothing told you when a product from a list had never come into the cart.
- A check of `checked` or `value` right after an action now looks again half a second after that action, and after the answer of the server if there is a request. If the app says something new before that answer, such as "Saved", the check goes on without it and leaves a note. If the app has changed it back to what it was, the check fails. Before, a box that was unchecked again after a moment passed. It still passes, with a note, when other text on the screen is gone as well. The app may have moved on then, for example from one question of a quiz to the next one, where nothing is chosen yet. If a new message says that the app could not save, the check fails. MimicProof knows such messages in English and Korean. **You may have to change a test** if the app does this on purpose, for example when it empties a field after sending it: check something that stays instead.
- When a button stays transparent with the mouse over it, `tap` says that it cannot be seen. Before, it said that another element was in the way.
- Before you have allowed an app, only the first page of its server is asked whether it answers, not the whole address in the config file.

### Fixed

- A test that checks a saved value after opening the app again no longer gets the note `already true before it` for the tap that saved it. The same goes for a link to another place on the same screen when the page starts to move a moment after the tap.
- Tapping the same button twice no longer submits a step twice in an app that moves on with a loop of `requestAnimationFrame`.
- Tapping a link again after a visit to another screen no longer waits for the whole time limit.
- `notVisible` now fails when an alert says only the text that should not be there, such as "Sign in first", also if the same text was a line on the screen before and is gone from there. Before, it passed. If your app names what it has removed in an alert with nothing but the name, check that alert with `visible` first.
- The guide now says to use `still` after `answer: dismiss`. A check with `visible` looks right away, so it misses an app that deletes something a moment after Cancel.
- `notVisible` with a `row` no longer fails because the page numbers below the list have a button with the same name.
- If a row is gone and only a menu has the same word, the result says so. Before, it said that the page does not show where the row begins.
- When the server answers 502, 503 or 504, the terminal says that the test stopped, not that it failed, as the report does.

### Android

Android is still not in the npm package. You need the source in the repository. It has now been tried on one phone, with Android 9.

- Tapping, typing, going back, scrolling and checking work on that phone. Before, the code had only been built, and Back and Enter did nothing.
- If something else got the tap, the step fails and says what it was. It does not tap again, since that could order something twice.
- When a row moves while the finger is down, as in a list that new rows push down, the finger is taken back and no other row is tapped. **Known problem:** if the list changes in the last few milliseconds, Android can drop the tap. The step then passes with a note.
- A check that a text is visible fails if a window or something in the app covers it completely. If MimicProof cannot tell, the result says so.
- A toast counts as visible if it has come up since the last tap, also when it is gone again. `notVisible` fails if the text came up in a toast, and the report shows the step to add if it should come up.
- If only the keyboard is in the way of an element, it is closed once in each step, and the step says so. `press: back` goes back also when the keyboard is up. If the app brings the keyboard up again at once, so that the Back key never gets to the app, the step fails and says so.

## 0.1.0-alpha.2 (2026-12-25)

### Added

- `mimicproof mcp` lets an AI tool, such as Claude Code, write tests with you. The AI tool starts it, opens your app, does one step after the other and saves the steps as a test. If a step does not work, nothing that the AI tool has already sent after it is done. Before a test is saved, it runs from the start without the AI tool and has to pass, and then once more with a wrong value in its last check and has to fail there. The AI tool sees nothing of an app until you allow it with `mimicproof ai <app>`, and then only names unless you allow all text. It does not get the passwords that MimicProof knows, what is in a field, or what people have written in an editor, such as the headings and links in a comment. Everything that it was shown is written to `.mimicproof/ai`, so that you can look it up. When the app asks something with `confirm()`, the AI tool is told to ask you for the answer, unless the app has `test_only: true`.
- `choose: { from: Shipping, option: Express }` chooses from a select box, by the words that people see. It waits for a list that comes late. If the option is not there, is sold out, or is there twice, the result says so and shows what is in the list. When the list has headings and several of them have an "Other", add `under`: `choose: { from: Category, under: Drinks, option: Other }`. For a list that the app draws itself, the result shows the two `tap` steps to write. In TypeScript: `app.choose({ field: 'Shipping' }, 'Express')`.
- `row` picks one of several elements with the same name by a text next to it: `tap: { text: Delete, row: Apple }` taps the "Delete" of the row that has "Apple" in it. It works for tables, lists and cards, in every step that names an element, and in checks: `expect: { visible: { text: Canceled, row: Apple } }`. When the page does not show where the row begins and ends, or several rows have that text, the step fails and says so instead of taking a guess. The same goes for a list inside something that is a row, too, such as the things in an order: if the button is not next to the text, but only in the bigger box or next to another thing in it, the step fails. A name that spans several rows of a table stands for all of them. When a step fails because several elements match, the result shows the line to write, and `look` shows such lines, too.
- `dialog: { text: Delete this order?, answer: accept }` answers a question that the app asks in a window of the browser, with `confirm()` or `prompt()`. `answer: dismiss` presses Cancel. If the window says something else or does not come up, the step fails. `dialog: accept`, without the words, says yes to whatever the app asks. If an alert comes up in place of the question, the result mentions it. For an `alert()`, `dialog: { text: Saved }` checks that it came up. **You may have to change a test:** before, every question was answered with Cancel. Now a test fails if it has no step that answers, and the result shows the line to add.
- `popups` in the config file lists windows that only come up now and then, such as an offer: `popups: [{ visible: Special offer, tap: Close }]` under the name of the app. When such a window holds up a step, MimicProof taps the button inside that window, goes on, and says so in the terminal and in the report. It never looks for the button on the rest of the page. If the page does not show where the window begins and ends, the step fails and shows how to name it.
- `test` saves a report as one HTML file in `mimicproof-report`. It opens without a network and without MimicProof, and shows what stopped each test, what to do next, the screen at that moment, every step with its time and line, and the errors of the app.
- The report says what happened after the last action: an error of the server or of the app, a dialog, or a message such as "Wrong email or password". If a password is missing, it shows the command that sets it. If the app's own server failed to save something, that comes first, also when another test passed with the same error. The same goes when the server could not give the data for a list, or did not answer at all. An error that may have nothing to do with the last action, such as a missing picture, is told next to the question whether the screen is right. If a cookie notice is in the way, it shows the step that closes it, and warns about buttons that may do more than that. When it says to wait longer, the command to copy already does. Several tests that stopped for one reason are shown as one.
- The passwords that the tests type, and the one in an address, are hidden in the report. Look through its pictures and its text before you send it, since they may show other things that are not meant for everybody. **Known problem:** in rare cases, a part of a password can still show, and sometimes nearly all of it, when the browser or the app has shortened a text.
- `--junit <file>` saves the results as JUnit XML for a build server.
- `mimicproof look <app>` shows what is on a screen from top to bottom, with a line for each element that you can paste into a test. Every line has been looked up on that screen and finds only that element. `--flow login.yaml` shows the screen after the steps of a test file, and `--find` only shows what has a text in it.
- When the output of `look` goes to another program, such as an AI tool, it shows nothing of the app until you allow it with `mimicproof ai <app>`. Then the program gets the names of buttons, links, fields and headings, but no other text and nothing that is typed into a field or an editor. If the app has moved on to another site, such as one to sign in with, the program gets nothing of that screen, since you have only allowed your app. In your own terminal, `look` shows it and says that it is another site.
- `role: menuitem` and `role: option` name an item of a menu or of a list that the app has drawn itself, also when its words are in a table as well: `tap: { role: menuitem, name: Location }`. **You may have to change a test** if it calls such an item `button`, `link` or `listitem`.
- When a step cannot find its element and nothing similar is there, the result names the buttons, links and fields on the screen. Before, a tap named only the buttons and links, typing only the fields, and a check on the first screen nothing.
- `test` no longer needs `--platform` when the app has settings for one platform only.
- When a test fails after a tap that changed nothing, the result says so if nothing in the app was listening for that tap, or if the tap came right after the page opened.
- When the address of an app is missing or in the wrong place in the config file, the message shows how to write it.
- When a test taps a picture button by its name, as in `tap: Delete`, the result shows the line to write instead: `tap: { role: button, name: Delete }`.
- When a text is gone but the line in its place still has the word, such as "Milk (deleting...)" in the place of "Milk", the result says that the app may be stuck. It also shows the check to add if the app is right, unless the line has a time or another number, which may differ on another day. There is no such note when the test has checked some text that is new since the last action.

### Fixed

- When a long text was cut off in the middle of a password, the beginning of that password was left in the output. This could happen with the text of a window that is in the way of a button. Passwords are now hidden before a text is cut. If the browser has cut an error itself, as in `"practice-S"... is not valid JSON` or in an object that the app has logged, the part of the password that is left is hidden, too.
- `doctor` connects to an address with a name and a password in it, such as `http://me:secret@localhost:3000/`. Before, it always said that it cannot connect. It also no longer shows the password, or what stands after the `?`.
- The name of a field no longer contains the options of its own select box, or an error in its label that is not shown yet. Before, `<label>Shipping <select>...</select></label>` could not be found as `Shipping`.
- `value` of a select box is now the option that people see, not the value behind it. **You may have to change a test:** write `value: Express`, not `value: exp`.
- A select box that the app has hidden to draw its own is no longer called visible because of its label.
- Buttons that show before the app listens to them. Many pages built with React, Vue and similar tools need a moment before their buttons work, and a tap in that moment was lost. MimicProof now waits until something listens and then taps once. This also covers a button inside a card that is a link, and the parts of a React page whose code arrives later, also when React runs the whole document as in Next.js and React Router.
- The title inside an SVG picture no longer counts as text on the screen. A button with such a picture and the text "Pay" is now found as `Pay`. The title is still the name of the picture. **You may have to change a test:** `tap: Delete` no longer finds a button that has only such a picture. Write `tap: { name: Delete }`. If the test fails, the result shows this line.
- Tests no longer fail when a message that was checked goes away by itself on a screen with little text: "Copied" turning back into "Copy", a message with the product, its price and buttons, or a message that comes up while the recommended products change. When a new row in a list or a table, such as a posted comment, or a box with several lines, such as a cart, goes away, the result says so: it may have been lost, or a job in the list may be done. When nothing at all is left on the screen, not even a picture, the test fails and says that the app may have crashed.
- Tests no longer fail when a dialog that said "Saved" closes, when "Deleted [Undo]" in the place of a row goes away, or when "Saved" goes away on the list that the app went back to, while the test is still checking that no error came up.
- `notVisible` no longer fails on an app that opens the details, or a question such as "Delete this?", in place of the list and comes back with a line such as "Buy milk [Undo]". This also covers a list with a single row that then says "Your list is empty".
- `notVisible` no longer fails on a Korean message whose name and ending are wrapped apart, such as "**김하늘**" and "님을 내보냈습니다", or "**사과**" and "을(를) 뺐습니다".
- `notVisible` with a number, such as `notVisible: 3`, no longer looks at dates, times, page numbers and the numbers of a list. The result no longer depends on the day the test runs.
- `notVisible: Milk` no longer leaves a note about another product, such as "Milk chocolate, on sale", on a screen opened after "Milk" was removed.
- `notVisible` now fails when a page such as "Delete this?" was opened in between and the row is still in the list. Before, there was only a note.
- A new box that starts with the same word as a title is no longer taken for that title when the test has checked only the title.
- When a check fails, the result no longer says that everything checked after the last tap was already true before it.
- There is no longer a note that the screen keeps changing when it changed only once while the app kept a connection open, as chat apps do.
- Typing into a tag field no longer fails when the app shows the text in another form: with marks between the digits, with some digits hidden, with a country code, as a number of people, as a picture, inside a shadow root, or after a slow server has answered. If the text shows up the way it was typed, there is no note any more. If one of two addresses is lost, the test still fails.
- `notVisible: Apple` no longer fails on a message such as "**Apple** was removed" when the rest of the sentence is in an element of its own. It still fails on "**Apple** could not be removed".
- A text that is also in a window hidden completely by the window on top is no longer reported as "more than one element". If something small only happens to lie over one of two buttons, it still is.
- `tap: Green` works when the text of a button takes no touches itself, as in the select boxes of Radix and shadcn, or when the `::before` of a link lies over the text, as in the menus of Ant Design. Before, the button was said to be in the way of its own text.
- `tap: Buy bread` works when that is only one line of a longer text. The tap lands on that very line.
- There is no longer a note that the app reported an error when Chrome only complains that the page uses the `unload` event.
- Tapping the same button several times in a row, such as "+" for a quantity, no longer takes 8 to 10 seconds for each tap. MimicProof still waits until the app has finished with the last tap, so that nothing is sent twice, but it now sees when nothing is left that could still be coming: no answer, no timer, no animation, no picture. If the screen only says something new, such as "Added", and no number on it has changed, that takes 2 seconds. If the app was already asking or listening to its server before the tap, or a clock is running on the page, it may take longer.
- A test that passed no longer has a note that the app reported an error when the server only said no (400, 401, 403, 409 or 422), as it should to a wrong password, or when the app stopped its own question. A test that failed still shows both.
- `tap` works when an empty layer inside a link or a button lies over its text, as in cards that are one big link. Before, the layer was said to be in the way.
- After `visible: Article 33 rewritten`, `notVisible: Article 33` no longer leaves a note that the words are part of a longer text, also when the app was opened again in between.
- Text without an element of its own, such as "Reported" in `<div><h2>Order 5</h2>Reported</div>`, is now found. Before, the result said that it was only part of a longer text.
- `notVisible: ""` always passed, whatever was on the screen. Looking for empty text, an empty name or an empty id is now refused before the test runs. To check that an element is gone or has no text left, write `notVisible: { id: total }`. If its empty box is still on the screen, `expect: { visible: { id: total }, text: "" }` now passes.
- Text that an app draws with CSS, such as `.error::after { content: attr(data-error) }`, is now found by `visible` and `notVisible`. Before, `notVisible: Invalid email` passed while the error was on the screen. Copies that CSS keeps hidden and the words of icon fonts do not count, and neither does text that is cut off or covered, such as the "Off" of a switch that is on, or a "Copied" that waits below its button.
- Text that CSS shows in capital letters is found both ways: `tap: Place Order`, as the app has written it, and `tap: PLACE ORDER`, as people see it. This also covers `visible`, `notVisible` and names. Text in letters that are neither, such as `place order`, is still another text.
- Text that is fading out no longer counts as visible, unless people can still read it for a second. Before, a check could pass on "mina is typing" in the moment it went away. If it fades out so slowly that people can still read it, the check passes with a note.
- A message that one animation shows and hides again, such as "Added" for two seconds, is checked while it is there. Before, the check waited for the end of the animation and could come too late.
- When the line to tap is there twice in one text, the tap fails and says so. Before, the first one was tapped.
- A button is now found by the `aria-label` of a picture or a text inside it, as screen readers name it.
- A message with a bar that shows how long it stays no longer makes each step wait 2 seconds and leave a note that the screen was still changing.
- `notVisible: Apple` now mentions the line "Apple $3.00" of a cart that is still full after the order, also when the page before said "Apple".
- `notVisible` with a `row` now mentions it when that whole row is not on the screen, since then it says nothing about the row.
- Requests that did not finish in time are now one note instead of a note for each of them.
- When a comment came up and went away again, the result no longer says that no text on the screen has changed since the last tap.
- Secret values are now hidden in more of the forms that an app may log them in: as part of a form, as codes of HTML, as JSON within JSON, or encoded twice. The name and password in an address such as `https://name:password@example.com` are hidden too, also in the terminal, and so are values after the `?` whose names say that they are secret, such as `?token=…`. When an address in the config file cannot be read, the message about it leaves them out. A secret is also found within a longer text in base64, as in the `Authorization` header.
- A picture of a failed test no longer shows a password that the app draws with CSS, or one that only a later test types.
- For tests in TypeScript, the values of environment variables whose names say that they are secret, such as `SHOP_PASSWORD` or `adminPw`, are hidden from the start if the test names them. A password that is written right into the code is only hidden once it has been typed.
- When the server answers with 502, 503 or 504 and the app has never opened, the result is now "could not be checked" with exit code 2, not a failure. An error 500 is still a failure.
- A request that the server turned down with 400, 401, 403, 409 or 422 is no longer counted as an error of the app in the terminal, since a test may check just that. The report still shows it.

## 0.1.0-alpha.1 (2026-12-24)

The first public version. It tests websites in Chrome, with tests written in YAML or TypeScript.
