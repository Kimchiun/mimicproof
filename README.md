<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Kimchiun/mimicproof/main/docs/readme/hero-dark.png">
  <img alt="MimicProof. Green means it works. Red tells you why." src="https://raw.githubusercontent.com/Kimchiun/mimicproof/main/docs/readme/hero-light.png">
</picture>

**Green covers what a test checks, and nothing else. Red tells you what went wrong, but not yet whether the app or the test is at fault.** [What to check when a test fails](docs/guide/when-a-test-fails.md) helps you decide.

MimicProof runs your app the way a person would: it opens a page, taps what is on the screen, types, and checks what appears. Tests are short files that anyone on the team can read.

The [homepage](https://mimicproof.js.org) gives a short tour, in English, Korean, Japanese and Chinese.

> **Status: alpha.** This is an early version for trying out. Web tests run today. What does not work yet is listed under [What works today, and what does not](#what-works-today-and-what-does-not).

```yaml
name: A customer can order a banana
app: shop
steps:
  - open: { reset: true }
  - use: login.yaml
  - expect: { visible: Products }
  - tap: Banana
  - expect: { visible: { id: price }, text: $4.50 }
  - tap: Order
  - type: { into: Recipient, text: Alex Kim }
  - type: { into: Address, text: 1 Main Street }
  - tap: Leave at the door
  - expect: { visible: { role: checkbox, name: Leave at the door }, checked: true }
  - tap: Pay
  - expect: { visible: Your order is complete }
```

`login.yaml` is a second short file with the steps for logging in. [Test your own site](#test-your-own-site) shows how to write one.

Here is that test on a working app, and on two broken ones:

![Three real runs of the example shop. On the working app all 14 steps pass. When the Pay button became "Pay later", the test fails after 10 seconds and names the similar button. When the loading screen never goes away, the test fails after 10 seconds and names the element in the way.](https://raw.githubusercontent.com/Kimchiun/mimicproof/main/docs/readme/runs.png)

The two runs on the right are shown from the step that failed. The steps before it passed.

## Why another UI testing tool

| What goes wrong | What MimicProof does |
|---|---|
| **The app is fine, but the test fails.** Someone reruns it, and after a while nobody trusts red. | Before every tap it checks that the element exists, is visible, has stopped moving, is enabled, and really receives the tap. You never write a sleep. |
| **The app is broken, but the test passes.** Text is in the page, yet no one can see it. | A check looks for what people can see. Text that is fully transparent, cut off, covered, or out of reach even by scrolling does not count. When it cannot tell whether something covers the text, it says so in a note. |
| **It is red, and nobody knows why.** | The failure names the condition that was not met, how long it waited, what was in the way, what looked similar, and what changed after the last tap. A [report](#when-a-test-fails) shows it with a picture of the screen. |

And four rules it keeps:

- **Same rules every run.** No AI is called while tests run, and no API key is needed.
- **It does not guess.** If two elements match, the test fails and lists both.
- **Secrets stay out of the output.** The passwords that your tests use, and values from `env`, are hidden in messages, app logs, screenshots and reports. Other text on the screen is not. In rare cases, [a part of a password can still show](docs/guide/when-a-test-fails.md#5-send-it-to-a-developer).
- **Nothing is sent anywhere.** MimicProof talks to your app and to nothing else. Reports stay on your computer until you send them. If you let an AI tool run MimicProof, that tool can pass on what it reads. [What it can see](docs/guide/ai-tool.md#allow-it-to-see-the-app) is partly up to you.

## What works today, and what does not

| | Status |
|---|---|
| Web tests in Chrome, written in YAML or TypeScript | Works |
| Failures explained in the terminal and in a [report](#when-a-test-fails), one HTML file with a picture of the screen | Works |
| A list of what is on a screen, with the line to write for each element | Works |
| Messages in English and Korean | Works |
| Windows 10 | Works |
| [Writing tests by asking the AI tool you already use](docs/guide/ai-tool.md) | New. **Only one test has been made this way so far**, with Claude Code on Windows and the example shop |
| Results as a JUnit XML file, for build servers | MimicProof writes the file, but it is **not yet tried** on a real build server |
| macOS | All of MimicProof's own web tests passed on macOS 26.2. The commands on this page are **not yet tried** there |
| Linux | With version 0.1.0-alpha.1, 925 of MimicProof's own 928 web tests passed. They have not been run there since, and the commands on this page are **not yet tried** |
| Sites behind a company proxy or VPN | **Not yet tried** |
| Android | Not in the npm package. The code in the repository has been tried on **one phone, with Android 9**. What can go wrong there is listed below |
| A report that says whether the app, the test or the environment is at fault | Planned. Today the report names errors of the app and its server, and asks you a question that helps you decide |
| Finding elements again after the app changes, reported as "recovered" and never as "passed" | Planned |
| iPhone | Planned |
| Side-by-side measurements against other tools | Planned. Until then, this page makes no claims about them |

**Four common things it cannot do on the web yet, or only in part.** Check them against your site before you spend time on it:

| Not yet | Where you meet it | Until then |
|---|---|---|
| Uploading a file | Profile photos, receipts | No way around it |
| New windows and tabs | Help pages, "Sign in with..." windows | The test stays in the first window and says so |
| Reading or tapping inside an iframe | Most card payment forms, some cookie windows | End the test before the payment. Ask a developer to turn the cookie window off on the test server. An error shown in an iframe goes unnoticed |
| Text with a part that changes | "Order #1042 is complete" | Check [something next to it, or its ID](docs/guide/your-own-site.md#text-that-changes-every-time) |

**Also not there yet:** dragging something to another place (pressing and holding does work), web tests in a phone's browser, typing into a window that the browser shows (`prompt()`), checking that an email arrived, comparing how a page looks, pinch to zoom, opening the app in a chosen language, and a slow mode for showing a run to others.

**Dates do work.** Type them as `2026-12-31` into a date field, whatever order the page shows them in. On a calendar that is part of the page, tap the day.

It also does not notice text that is there but too hard to read: nearly transparent, blurred, the same color as its background, or hidden with a CSS filter. That counts as visible today.

**On Android, three kinds of screens can fool it, and the result does not say so.** Android tells MimicProof too little about them. The first and the last are about apps made with Jetpack Compose. A developer can tell you whether yours is.

- A Compose button with something invisible on top that takes the tap. The step passes, although the button was not tapped
- A button that is on the screen, but does not react to taps yet. This step can pass, too
- Text behind something that the app draws itself with Compose. It counts as visible

## Test your own site

First look through [the four things it cannot do yet](#what-works-today-and-what-does-not). They decide which pages you can test.

You need [Node.js 22.18 or later](https://nodejs.org) and Chrome. If you already have Node.js, type `node --version` to see which one.

**On Windows, use PowerShell**, not Command Prompt. If it says that running scripts is disabled, type `npm.cmd` instead of `npm`, and `npx.cmd` instead of `npx`. The rest of the command stays the same.

You will make four short files in a folder of your own. The examples use a site at `http://localhost:3000/`. Replace the address and the words with yours.

**1. Make a folder and install MimicProof in it.**

```powershell
# Windows PowerShell
mkdir C:\Users\sam\my-tests
cd C:\Users\sam\my-tests
```

```sh
# macOS, Linux
mkdir ~/my-tests
cd ~/my-tests
```

```sh
npm init -y
npm install --save-dev mimicproof@alpha
npx mimicproof --version
```

Do not skip `npm init -y`. Without it, npm may install into a folder above this one. `npx mimicproof --version` shows the version you got.

**2. Make four empty files.** Making them in the terminal gives them the right names:

```powershell
# Windows PowerShell
New-Item mimicproof.config.yaml, first.yaml, login.yaml, orders.yaml
notepad mimicproof.config.yaml
```

```sh
# macOS, Linux
touch mimicproof.config.yaml first.yaml login.yaml orders.yaml
```

The last Windows line opens the settings file in Notepad. On macOS and Linux, use any plain text editor. Put this in it, with the address of your site, and save:

```yaml
apps:
  my-site:
    web:
      url: http://localhost:3000/
```

- **The spaces at the start of a line matter.** Copy them as they are, and do not use tabs.
- `my-site` is a name you choose. The `app:` line of every test has to say the same name.
- **If you make a file with "Save as" instead**, Notepad may call it `first.yaml.txt`, and Windows hides the `.txt`. MimicProof then says that there is a file named `first.yaml.txt`. To fix the name, type `Rename-Item first.yaml.txt first.yaml`.

**3. Look at your first page.** MimicProof can tell you what to write:

```sh
npx mimicproof doctor
npx mimicproof look my-site
```

`doctor` lists what is ready and tells you how to fix what is not. `look` opens your site and lists what is on the first page, from top to bottom, with the line to write for each element. For the example shop of this project, the list is:

```text
  - expect: { visible: Corner Grocer }                               # heading
  - expect: { visible: "Fresh groceries, at your door by tonight" }  # text
  - type: { into: Email, text: "" }                                  # field
  - type: { into: Password, text: "" }                               # password field
  - tap: Log in                                                      # button
```

Each line was tried on that page and finds only that element. What comes after the `#` is a note for you. It can stay in the test.

**4. Write a first test.** Open `first.yaml` the same way (`notepad first.yaml`). Write the first four lines yourself, and copy the last one from your list. A heading is a good choice, because it does not change every day:

```yaml
name: The home page opens
app: my-site
steps:
  - open
  - expect: { visible: Welcome to Acme }
```

**If you write such a line yourself, write the whole text, with the same capital letters.** If the page says "Welcome to Acme", then `visible: Welcome` fails, and the message shows you the longer text. Text with a colon, a `#` or a comma needs quotes: `visible: "Total: $4.50"`.

**5. Run it from the same folder:**

```sh
npx mimicproof test first.yaml
```

Add `--headed` to watch the test in a browser window.

The last line of the test says where its **report** is, such as `Report: mimicproof-report\1224-0705.html`. Double-click that file to open it in your browser. If the test failed, [start there](#when-a-test-fails).

**6. Log in.** Put the steps for logging in into their own file, `login.yaml`, so that every test can use them:

```yaml
name: Log in
steps:
  - tap: Log in
  - type: { into: Email, text: test@example.com }
  - type: { into: Password, env: MY_SITE_PASSWORD }
  - tap: { role: button, name: Log in }
```

- `into` is the label next to the field. To see what the fields on your login page are called, save the file with only the first step in it, `- tap: Log in`, and type `npx mimicproof look my-site --flow login.yaml`. It does that step and lists the page that comes up.
- `env: MY_SITE_PASSWORD` means "use the value that I set under this name in the terminal". The password itself is never in the file. You can choose the name. **Do not write `text: "${MY_SITE_PASSWORD}"`**, as in some other tools. MimicProof does not put the value in there. It stops before the test runs and shows the line to write.
- The last step says `role: button` because the title of this page is also "Log in", and MimicProof does not guess between the two.

Then write a test that uses it, `orders.yaml`. Check something that only people who are logged in can see, such as "Your orders" or "Log out". Your own name is not enough if visitors can see it too, for example as the author of a post:

```yaml
name: A customer sees their orders after logging in
app: my-site
steps:
  - open: { reset: true }
  - use: login.yaml
  - expect: { visible: Your orders }
```

`reset: true` starts without cookies, so that you are never logged in already.

**7. Set the password and run it.** Use an account made for testing, because the terminal may remember what you typed. Keep the single quotes. With double quotes, a `$` in the password would be changed.

```powershell
# Windows PowerShell
$env:MY_SITE_PASSWORD = 'your test password'
```

```sh
# macOS, Linux
export MY_SITE_PASSWORD='your test password'
```

```sh
npx mimicproof test orders.yaml
```

The output shows `(hidden value)` instead of the password. The terminal forgets it when you close the window, so set it again in each new one.

**Next:** [Testing your own site](docs/guide/your-own-site.md) covers lists to choose from, lists with the same button on every row, links that look like buttons, buttons that are only a picture, text that changes, questions such as "Delete this order?", windows that pop up, logins that need a code, and checking that something was really saved. If you want to describe a test in your own words and let an AI tool write it, read [Writing tests with an AI tool](docs/guide/ai-tool.md).

## Try the example shop

This is where you can break an app on purpose and see what MimicProof says. The shop and its ten bugs are in the repository, not in the npm package, so you also need [Git](https://git-scm.com/downloads). Here you run MimicProof from its source, so the command is `node src/cli.ts` instead of `npx mimicproof`. The shop also has settings for Android, so add `--platform web`. With an older Node.js than 22.18 it stops with `Unknown file extension ".ts"`.

**1. Get the code.** `cd ~` goes to your own user folder first, so that the code does not end up inside `my-tests`:

```sh
cd ~
git clone https://github.com/Kimchiun/mimicproof.git
cd mimicproof
npm install
pwd
```

The last line prints the full path of this folder, such as `C:\Users\sam\mimicproof`. You need it in step 4.

**2. Check your setup**

```sh
node src/cli.ts doctor --platform web
```

It lists what is ready and tells you how to fix what is not. One `FIX` is expected here, `Cannot connect to shop`, because you start the shop in the next step.

**3. Start the example shop** and leave it running

```sh
npm run shop:web
```

If you see `EADDRINUSE`, something is already using its address. Most likely the shop is still running in another window, and you can go on with step 4.

**4. Open a second terminal and go to the same folder.** A new terminal does not start there. Use the path from step 1:

```sh
cd C:\Users\sam\mimicproof
```

**5. Set the shop's password, then run the test.** The password only exists inside the example.

```powershell
# Windows PowerShell
$env:SHOP_PASSWORD = "shop-pass-1"
```

```sh
# macOS, Linux
export SHOP_PASSWORD=shop-pass-1
```

```sh
node src/cli.ts test examples/flows/order.yaml --platform web
```

You should see 14 steps pass. Add `--headed` to watch it happen in a browser window.

**6. Break the shop.** In `examples/flows/order.yaml`, change the first step and run it again:

```yaml
  - open: { reset: true, params: { bug: pay-later } }
```

After 10 seconds you get the failure in the picture above, and [a report](#when-a-test-fails). The command in the report starts with `npx mimicproof`. Here, type `node src/cli.ts` instead.

[The example shop](examples/SHOP.md) has ten bugs like this one to try. Change the line back when you are done.

## When a test fails

**Open the report.** Every run saves one, a single HTML file in the folder `mimicproof-report`. The end of the output says which file it is.

![A report. At the top: Could not tap "Pay". It was not on the screen, but something similar was: "Pay later" (button). Below it are a question with what to do for each answer, and a picture of the screen with a red box around "Pay later".](https://raw.githubusercontent.com/Kimchiun/mimicproof/main/docs/readme/report.png)

It says what went wrong, shows the screen at that moment, and asks you a question. Your answer tells you whether to update the test or to send the file to a developer. They can open it without internet and without MimicProof. A new run never replaces an earlier report.

**Look through a report before you send it.** The passwords that your tests use are hidden, but other text from the screen is not, such as a customer's name or a new key that the app shows. In rare cases, [a part of a password can be left in it](docs/guide/when-a-test-fails.md#5-send-it-to-a-developer), too. If your project is in Git, add `.mimicproof/` and `mimicproof-report/` to your [`.gitignore`](docs/guide/your-own-site.md#if-the-project-is-in-git), so that they are not shared with the tests.

[When a test fails](docs/guide/when-a-test-fails.md) helps when the question in the report is not enough.

## Commands

| Command | Example | What it does |
|---|---|---|
| `open` | `- open: { reset: true }` | Opens the app. `reset` starts fresh, without cookies or saved data |
| `tap` | `- tap: Pay` | Taps an element |
| `longPress` | `- longPress: Photo 1` | Presses and holds |
| `type` | `- type: { into: Email, text: a@example.com }` | Types into the field with that label. Use `env: NAME` instead of `text` for secrets |
| `clear` | `- clear: Email` | Empties a field |
| `choose` | `- choose: { from: Shipping, option: Express }` | Picks an option from a select box (`<select>`), by the words you see. For a list that the app draws itself, use `tap` twice: once to open it, once on the option |
| `dialog` | `- dialog: { text: Delete this order?, answer: accept }` | Answers a question that [the browser shows in a window](docs/guide/your-own-site.md#questions-and-messages-in-a-window). `accept` presses OK, `dismiss` presses Cancel. If the app asks and no step answers, the test fails |
| `press` | `- press: enter` | Presses a key: `enter`, `tab`, `escape` or `back` |
| `scrollTo` | `- scrollTo: Terms of service` | Scrolls up and down until the element is visible |
| `swipe` | `- swipe: left` | Swipes across the middle of the screen |
| `expect` | `- expect: { visible: Thank you }` | Checks what is on the screen: `visible`, `notVisible`, [`still`](docs/guide/your-own-site.md#when-nothing-should-change), `text`, `value`, `enabled`, `checked`, `count` |
| `use` | `- use: login.yaml` | Runs the steps of another file |

Plain words match text people can see, and they have to be the whole text, not a part of it. Buttons, fields and line breaks split a text, so `visible: Banana` finds a row that reads "Banana [Delete]", but not "Banana juice". What a field holds is checked with `value` instead. For a select box, that is the option you see, such as `value: Express`. To be more precise, combine `id`, `role`, `name` and `text`: `- tap: { role: button, name: Pay }`.

**If every row of a list has the same button**, add a text from the row: `- tap: { text: Delete, row: Apple }`. This works in checks, too: `- expect: { visible: { text: Canceled, row: Apple } }`. [More about rows](docs/guide/your-own-site.md#several-buttons-with-the-same-name).

**If a newsletter or cookie window gets in the way**, list it once in `mimicproof.config.yaml`. It is then closed in every test, whenever it is in the way, and you need no step for it. [How to list it](docs/guide/your-own-site.md#windows-that-only-appear-sometimes).

Capital letters count: `place order` does not find "Place Order". Some pages only make their text look like capital letters. If the app has "Place Order" and the screen shows "PLACE ORDER", both ways of writing it work.

**What it takes to pass.** A green result should mean that something was really confirmed:

- A test without an `expect` step fails.
- `notVisible` needs a `visible` check after the same action. An empty page has no error message on it either.
- `notVisible` keeps watching until the time limit (10 seconds after the last action, unless you change it), because error messages often come late. Several `notVisible` checks after one action share that time.
- `notVisible` does not catch an error message that goes away by itself before the time limit, and there is no note about it. So check the message for success, too, and [put that check first](docs/guide/your-own-site.md#checks-that-prove-something).
- `notVisible` looks wider than `visible`. It also fails when the words are still there next to something else, such as a close button, an icon or another sentence. If one line with those words did go away and another one stays, such as a list of recently viewed items, the test passes with a note that shows what is left.
- If a field drops part of what was typed, such as the point in 1.5, the test fails. Separators in phone numbers, dates and amounts may come and go. To test that a field refuses something, check what it holds right after typing:

  ```yaml
    - type: { into: Nickname, text: abcdefghijk }
    - expect: { visible: { role: textbox, name: Nickname }, value: abcdefghij }
  ```

- If the app changes a checkbox or a field back right after a tap or after typing, a check of `checked` or `value` fails. [How long it watches, and what to do if the app should do that](docs/guide/your-own-site.md#when-the-app-changes-it-back).

- Tapping the same button twice waits until the app has finished the first tap, so nothing is sent twice by accident.
- If everything you check after a tap was already true before the tap, the test passes with a note that says so. If the tap should change nothing, write [`still`](docs/guide/your-own-site.md#when-nothing-should-change) instead of `visible`: `- expect: { still: 1 item left }`.

There are no loops or conditions in YAML, on purpose. When a test needs real programming, write it in TypeScript with the same commands. Saved as `orders.ts` next to your other files, this one runs with `npx mimicproof test orders.ts`:

```ts
import { flow } from 'mimicproof';

flow('A customer sees their orders after logging in', 'my-site', async (app) => {
  await app.open({ reset: true });
  await app.tap({ text: 'Log in' });
  await app.type({ field: 'Email' }, 'test@example.com');
  await app.type({ field: 'Password' }, process.env.MY_SITE_PASSWORD!, { secret: true });
  await app.tap({ role: 'button', name: 'Log in' });
  await app.expect({ visible: { text: 'Your orders' } });
});
```

Some other commands in TypeScript:

```ts
await app.choose({ field: 'Shipping' }, 'Express');
await app.tap({ text: 'Delete', row: 'Apple' });
await app.dialog({ text: 'Delete this order?', answer: 'accept' });
await app.expect({ still: { text: '1 item left' } });
```

**In the terminal:**

| Command | What it does |
|---|---|
| `npx mimicproof test first.yaml` | Runs a test. Add more files to run several |
| `npx mimicproof look my-site` | Lists what is on the screen, with the line to write for each element. `--flow login.yaml` does the steps of that file first. `--find pay` lists only what has this text in it. `--all` lists everything, even if it is long |
| `npx mimicproof ai my-site` | Asks you whether AI tools may see the names on the screens of this app. Until you allow it, they see nothing of it. Type this in a window that you have opened yourself. `--off` takes it back. [The reports are not part of this](docs/guide/ai-tool.md#what-this-does-not-cover) |
| `npx mimicproof mcp` | [Lets an AI tool write tests with you](docs/guide/ai-tool.md). The AI tool starts this itself, so you do not type it |
| `npx mimicproof doctor` | Lists what is ready, and how to fix what is not |

**Options for `test`:** `--junit results.xml` also saves the results [for a build server](docs/guide/your-own-site.md#on-a-build-server). `--timeout` sets the longest wait for each step in milliseconds (10,000 by default). `--lang ko` shows messages in Korean; `lang: ko` in the config file does the same for everyone on the project. `--version` shows which version you have. `--platform web` is only needed when an app has settings for more than one platform.

**Exit codes:** `0` passed, `1` failed, `2` could not be checked, because of the test file, the settings, the environment or MimicProof itself.

**If the output says that text of the screen is left out**, an AI tool may be able to read it. This happens in a window that an AI tool has opened, and if you send the output to a file. The report has that text. On a build server, nothing should be left out. If it is, [set `CI` to `true` there](docs/guide/your-own-site.md#on-a-build-server).

## Working on MimicProof

```sh
npm test              # the engine, without a browser
npm run test:web      # real Chrome, takes a few minutes
npm run test:report   # the report, in real Chrome, takes about a minute
npm run test:look     # look and ai, in real Chrome, takes one or two minutes
npm run test:mcp      # the connection for AI tools, in real Chrome
npm run typecheck
```

| Folder | What is in it |
|---|---|
| `src/core` | Waiting, finding elements and running steps. Shared by every platform |
| `src/drivers` | What differs between platforms |
| `src/report` | The HTML report and the JUnit file |
| `src/look` | The list of what is on a screen |
| `src/ai` | How much of an app AI tools may see |
| `src/mcp` | The connection for AI tools |
| `src/i18n` | Every message, in English and Korean |
| `android` | The small agent that runs on Android devices, and the example shop for Android |
| `examples` | The example shop and its tests |
| `docs/guide` | Help for people who write tests, in English |

## License

[Apache License 2.0](LICENSE). The fonts of the homepage are under the [SIL Open Font License](site/fonts/SOURCE.md).
