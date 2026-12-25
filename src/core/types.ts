import type { Messages } from '../i18n/en.ts';
import type { Popup } from './popups.ts';

export type Platform = 'web' | 'android' | 'ios';

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; width: number; height: number }

export type Role =
  | 'button' | 'link' | 'textbox' | 'checkbox' | 'radio' | 'switch' | 'combobox' | 'tab' | 'menuitem' | 'option'
  | 'heading' | 'image' | 'list' | 'listitem' | 'text' | 'other';

export interface UiNode {
  id: string;
  parent?: string;
  testId?: string;
  role: Role;
  name?: string;
  /**
   * All the text shown in this element, inner elements included. For an element that is not visible, the text it would show.
   * Buttons and links that show only a picture use the name given to them in hidden text.
   */
  text?: string;
  /** The text written directly in this button or link, without inner elements. Used for tapping a button with a number badge by its name. Missing if it equals text. */
  own?: string;
  /** The same texts as the app has written them, if CSS shows them in other letters, as text-transform: uppercase does. Only the ones that differ. */
  written?: { name?: string; text?: string; own?: string; line?: string };
  /** Text written directly in this element that people cannot see. Only used to explain why something was not found. */
  aside?: string;
  /** text is a hidden name, not text people can see. They only see a picture. */
  silent?: boolean;
  /**
   * Only on elements that start their own line (paragraphs, cells, list items) and on buttons. The visible text of that line without the lines inside it, with boundaries between the pieces.
   * \n is a line break, \u0002 is where an inner element starts or ends, and \u0001 and \u0004 are the start and end of a button or field inside. Places that read as one word get none.
   */
  line?: string;
  /** Which place in the page the line is in: the kinds of the elements around it and which one of its kind each is. A line that takes the place of another one has the same spot. */
  spot?: number;
  /** It has text and floats above something else. dialog: a dialog, fixed: stays in place when scrolling, placed: given a position. */
  float?: 'dialog' | 'fixed' | 'placed';
  /** The ids of the lines it covers. */
  covers?: string[];
  /** A toast of Android. It goes away by itself after a few seconds. */
  toast?: true;
  /** The app has marked it as a message for screen readers: an alert, a status. */
  live?: boolean;
  /** Some words are not wrapped in an inner element: the outer element of "<b>Apple</b> was removed". */
  prose?: boolean;
  /** The text drawn in a field or select box: the value, the chosen option or the placeholder. With hint, it is the placeholder. */
  drawn?: string;
  hint?: boolean;
  value?: string;
  /** It is in an area that people write in, such as a comment with bold text and headings, or it is that area. The app does not always say that this is a field. */
  rich?: boolean;
  /** Its label is such an area, or has one in it. So people have written its name. */
  called?: boolean;
  /** Drawn with CSS (Driver.drawn). What it belongs to and how. */
  css?: Drawn;
  bounds: Rect;
  /** People can see it. Also true for elements that need scrolling. Whether something covers it is not considered. */
  visible: boolean;
  /** Why it is not visible. Only set if the driver knows. */
  hiddenBy?: 'cut' | 'faint' | 'empty';
  /** How opaque it is, from 0 to 1, together with everything around it. Missing when it is not see-through at all. */
  dim?: number;
  /** Not visible, but it can be tapped. If it is transparent, the driver checks whether it appears when the mouse is over it, and then taps. */
  faint?: boolean;
  enabled: boolean;
  editable: boolean;
  /** Elements that tapping and typing do nothing for. choose: a select box and its options, which need a command of their own. upload: a file field, which is not supported yet. */
  unsupported?: 'choose' | 'upload';
  /** The app says that it is for looking for something: a search field, or a field in a search form. */
  search?: boolean;
  checked?: boolean;
  focused?: boolean;
  /** Inside an animation that repeats forever. It can move even when the screen counts as settled. */
  moving?: boolean;
  /** The app says that it is one of several: a row of a table, an article. Items of a list have a role of their own. */
  row?: boolean;
  /** A list that can be scrolled and leaves out the rows that are out of view. They are not in nodes at all, so a row that is missing may still be in the list. */
  more?: boolean;
  /** A cell of a table, and how many rows it takes. Other things in the row are not beside it by chance. */
  cell?: number;
  /** What the app has made it from, such as its tag and classes, with spaces in between. Rows of one list are made alike, the parts of a card are not. Missing if the driver does not know. */
  kind?: string;
  /** A link to another place on the same screen: <a href="#price">. */
  anchor?: boolean;
  /** If true, value is empty. The driver does not read the value. */
  secure: boolean;
}

export interface Snapshot {
  /** Grows each time the screen changes. When the app opens a new document, it becomes an unrelated number. Pass it on to waitForChange as it is. */
  revision: number;
  /** The screen was read after two frames in a row were the same. */
  settled: boolean;
  /** It has not settled, but only things like the bar that shows how long a message stays are still changing. */
  calm?: boolean;
  /** Nothing is drawn at all: no text, no picture, no box. Missing if something is, or if the driver cannot tell. picture: there is only a picture behind the whole page. */
  blank?: boolean | 'picture';
  viewport: Rect;
  /** Where this is in the app. address: without the server, and with what comes after the "?". born: another one for each document that the app has loaded. Missing if the driver does not know. It may have secrets in it. */
  page?: { address: string; born: string };
  nodes: UiNode[];
  /** Areas on the screen that cannot be read inside (iframe, canvas). */
  unseen?: { id: string; what: string }[];
  /** Server requests that did not finish in time. */
  unfinished?: string[];
}

export type Key = 'back' | 'enter' | 'tab' | 'escape';

export type Input =
  /** Replaces what was in the field with text. */
  | { kind: 'text'; node: string; text: string }
  | { kind: 'clear'; node: string }
  | { kind: 'key'; key: Key }
  | { kind: 'swipe'; from: Point; to: Point };

/** Whether an element receives touches. If it cannot be known, the answer is unknown instead of a guess. blocked: it was not tapped. missed: it was, but something else got the tap. There is no taking that back, so it must not be tried again. */
export type Reception =
  | { kind: 'yes' }
  /** unseen: nothing is over it, but people cannot see it. */
  | { kind: 'blocked'; by: string; unseen?: true }
  | { kind: 'missed'; by: string }
  | { kind: 'unknown'; why: string };

/**
 * by, yes: the element answers by itself or the app listens on it or right around it. maybe: the app only listens on the whole page, so we cannot tell whether it is meant for this element.
 * no: nothing listens. calm: how long ago, in milliseconds, the page last loaded or ran code that could start listening.
 * own: the browser does something by itself even if nothing listens. outer: what listens is only around it, and may well be meant for something else. page: its address, with the names but not the values after the "?". visit: tells one opening of the page from the next.
 */
export interface Hearing { by: 'yes' | 'maybe' | 'no'; calm: number; own?: boolean; outer?: boolean; page: string; visit: string }

/** refused: this value cannot go into this element. Trying again will not help. */
export type Outcome =
  /** Only set if what went into the field differs from what was written. For a password field, one dot per character. */
  | { kind: 'yes'; got?: string; /** Some of the written text is missing. */ lost?: boolean; /** The pieces that the app took out of the field while typing, as tag fields do. */ taken?: string[]; /** What the field itself held right after the last character, if all of it went into one field that can be read. */ has?: string }
  | Exclude<Reception, { kind: 'yes' | 'missed' }>
  | { kind: 'refused'; why: string };

/** One line of a select box, as people see it. */
export interface Option { label: string; /** The heading it is listed under. */ group?: string; /** It cannot be chosen now, such as a size that is sold out. */ off?: boolean; chosen?: boolean }

/** Code inside the page or device does not write messages. It only sends the reason, and the driver turns it into the chosen language. */
export type Cause = keyof Messages['cause'];
export interface Told { kind: 'blocked' | 'missed' | 'unknown' | 'refused'; cause: Cause; what?: string }

/** Whether an element is completely covered by something else. unsure means that we cannot tell whether it shows through. */
export interface Inspection { covered: 'no' | 'yes' | 'unsure'; /** What covers it. Only set if the driver knows. */ by?: string; /** The keyboard of the device covers it, and nothing else has to go away. */ keyboard?: boolean; /** Not known because that place is moving. We can tell once it stops. */ moving?: boolean; /** Not known because it is outside the screen. We can tell once it is scrolled into view. */ far?: boolean; /** By calculation, no scrolling can bring it into the screen. */ unreached?: boolean; /** For a text drawn with CSS: we could only look at the element it belongs to. */ host?: boolean }

/** A box that people can scroll up and down. Only the ones on the screen now are listed. */
export interface Roll {
  id: string;
  /** The part that shows on the screen. */
  box: Rect;
  /** How far it can still scroll up and down. */
  up: number; down: number;
  /** Scrolling here moves this box and nothing else. Missing if there is no such place. */
  at: { up?: Point; down?: Point };
}

/** One request the app sent to a server. Times are in milliseconds by the device's clock. */
export interface Call {
  /** The method and address, without the query string. */
  to: string;
  at: number;
  /** When the answer came. Missing if it has not come yet. */
  done?: number;
  /** When the answer started to arrive, if it is not complete. */
  begun?: number;
  /** It fetched something for the screen itself, such as a script or a new page. */
  file?: boolean;
  /** What it has sent, one by one for each field. undefined if that cannot be read. It may have secrets in it. */
  values?: () => string[] | undefined;
  /** It only asks for something, although it is no GET: a GraphQL query. */
  asks?: () => boolean;
}

export interface DeviceEvent {
  at: number;
  source: 'app' | 'network' | 'device';
  level: 'info' | 'error';
  message: string;
  /** The text of a window of the browser that the app has opened with alert(), confirm() or prompt(). */
  dialog?: string;
  /** The message is what a toast of Android said, one text in each line. before: it came up before the last action, but we have only heard of it now. */
  toast?: 'fresh' | 'before';
  /** This happens in apps that work well, too, so a test that passed does not mention it. */
  usual?: true;
  /** The browser has asked whether to leave a page with something on it that is not saved. */
  leaving?: true;
  /** The HTTP status, if a server answered a request for a page or for data with an error. Missing for files such as pictures and scripts. */
  status?: number;
  /** No answer came to a request for data, since the server could not be reached or closed the connection. */
  unanswered?: true;
  /** The app has opened a new window of the browser. closed: it is not there any more. */
  window?: 'open' | 'closed';
  /** The request was for the page itself. */
  page?: boolean;
  /** The code of the app stopped with this error. */
  thrown?: boolean;
  /** The browser has cut a long value in the message. A secret in it may be there only in part. */
  cut?: true;
}

export interface AppTarget {
  web?: { url: string };
  android?: { package: string; activity?: string; apk?: string };
  ios?: { bundleId: string; app?: string };
  /** Windows that only come up now and then. A step that is held up closes them. */
  popups?: Popup[];
}

export interface OpenOptions {
  /** Clears saved data and sign-ins before opening. */
  reset: boolean;
  /** Sent in the query string on the web, and as intent extras on Android. */
  params: Record<string, string>;
}

/**
 * A platform only reads the screen and sends input.
 * How long to wait and which element to pick is decided by the engine alone.
 */
/** Text that CSS draws with ::before or ::after. It is not in the page, so snapshots do not have it. */
export interface Drawn {
  /** The element it belongs to. */
  host: string;
  text: string;
  /** The text as the app has written it, if CSS shows it in other letters. */
  written?: string;
  before: boolean;
  /** bare: the element shows nothing else. beside: the element has text of its own that it is joined to. inside: the element shows something else that it is not joined to. */
  as: 'bare' | 'beside' | 'inside';
  /** Where it is, as far as people can see it or scroll to it. Missing if the driver could not find that out. */
  at?: Rect;
}

/** Windows of the browser with a question: confirm() and prompt(). While one is open, the page stands still and answers nothing. */
export interface Asks {
  /** The words of the one that is open now. */
  open(): string | undefined;
  /** Calls back when one opens. Returns how to stop that. */
  watch(heard: (words: string) => void): () => void;
  /** Presses OK or Cancel. */
  answer(yes: boolean): Promise<void>;
}

export interface Driver {
  readonly platform: Platform;
  /** Missing where such windows are part of the screen. */
  readonly asks?: Asks;
  open(app: AppTarget, options: OpenOptions): Promise<void>;
  close(): Promise<void>;
  /**
   * Reads the screen. Two snapshots in a row must be at least one frame apart.
   * With settleMs, it keeps reading for up to that long until two frames in a row are the same and the server requests
   * that started after the action are done, and returns only the last screen.
   * spare: how much more to send after the place where a text is cut, until the next snapshot. A secret that goes across that place can only be found with the rest of it. See dropRest.
   */
  snapshot(settleMs?: number, spare?: number): Promise<Snapshot>;
  /** Returns as soon as the screen changes after revision. If it already has, it does not wait. */
  waitForChange(since: number, timeoutMs: number): Promise<'changed' | 'timeout'>;
  /**
   * Checks whether the element receives touches at that point and, if nothing is in the way, taps right away.
   * If the screen changes in between so that another element would be tapped, it stops and returns blocked. With exact, no other point of the element will do.
   */
  press(node: string, at: Point, holdMs: number, exact?: boolean): Promise<Reception>;
  /** Where one line of the text in an element is drawn, when the element has several. Missing for drivers that cannot tell. */
  lineAt?(node: string, line: string): Promise<Point | undefined>;
  /** The lines of a select box, or undefined if it is something else. open: gives it the focus first, since some apps only fetch the lines then. */
  offers?(node: string, open: boolean): Promise<Option[] | undefined>;
  /** Chooses the line at that place in the list. label: the line that was there when we looked. */
  choose?(node: string, at: Point, index: number, label: string): Promise<Reception>;
  /** Whether anything would answer a tap on the element at that point. Missing for drivers that cannot know. */
  hears?(node: string, at: Point): Promise<Hearing>;
  /**
   * Looks closely at whether each element is covered. Elements that scrolling would uncover do not count as covered.
   * With part text the text has to show; with any it is enough if some part of the element shows.
   */
  inspect(nodes: string[], part: 'text' | 'any'): Promise<Inspection[]>;
  /** Whether people may see something of the app that is not in the last snapshot, because the platform does not tell what is behind a dialog. Missing for drivers that see everything. */
  behind?(): Promise<boolean>;
  /** Lists the boxes that can be scrolled now, widest first. Without this, only the middle of the screen is scrolled. */
  rolls?(): Promise<Roll[]>;
  /** The element that took the last scroll instead of the box, such as a map that zooms. After asking, rolls lists places outside that element first. */
  swallowed?(): Promise<string | undefined>;
  /**
   * Closes the keyboard of the device if it is up and, with node, lies on that element. none: it is not. stays: it cannot be closed.
   * left: it may be that the app has gone back to the screen before instead. Missing for drivers without such a keyboard.
   */
  closeKeyboard?(node?: string): Promise<'closed' | 'none' | 'stays' | 'left'>;
  /** Scrolls an element from outside the screen into view. */
  reveal(node: string): Promise<void>;
  /** Text only goes into node. If the focus is somewhere else, it types nothing and returns blocked. */
  perform(input: Input): Promise<Outcome>;
  /** Takes a picture with the text of the elements in mask hidden. If it cannot confirm that they are hidden, it throws an error instead of returning the picture. */
  screenshot(mask: string[]): Promise<Uint8Array>;
  events(): DeviceEvent[];
  /** Whether a server has ever answered with a page of the app, and not with an error. Missing for drivers that cannot tell. */
  opened?(): boolean;
  /** Texts drawn with CSS that contain those words and can be seen, or scrolled to. Every element has to be asked, so it is only called for words that were not found on the screen. Missing for drivers without CSS. */
  drawn?(words: string): Promise<Drawn[]>;
  /** Whether something covers a text that was found with drawn. */
  inspectDrawn?(text: Drawn): Promise<Inspection>;
  /** Requests sent since the app was opened, without images and analytics signals. Missing for drivers that cannot see the traffic. */
  calls?(): Call[];
  /**
   * What can still wake the app without the user. due: when timers will fire that were set since the tap, and older ones that have not fired since `heard`, the last answer. last: when such a timer last fired.
   * streams: how many connections or workers can wake the app without a timer. jobs: how many things that the browser does for the app since the tap are not finished, or only just, such as making a key from a password or loading a picture. loops: how many older timers fire again and again.
   */
  timers?(since: number, heard: number): Promise<{ due: number[]; last: number; streams: number; jobs: number; loops: number }>;
}
