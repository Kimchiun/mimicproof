import type { Messages } from '../i18n/en.ts';

export type Platform = 'web' | 'android' | 'ios';

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; width: number; height: number }

export type Role =
  | 'button' | 'link' | 'textbox' | 'checkbox' | 'radio' | 'switch' | 'combobox' | 'tab'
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
  /** Text written directly in this element that people cannot see. Only used to explain why something was not found. */
  aside?: string;
  /** text is a hidden name, not text people can see. They only see a picture. */
  silent?: boolean;
  /**
   * Only on elements that start their own line (paragraphs, cells, list items) and on buttons. The visible text of that line without the lines inside it, with boundaries between the pieces.
   * \n is a line break, \u0002 is where an inner element starts or ends, and \u0001 and \u0004 are the start and end of a button or field inside. Places that read as one word get none.
   */
  line?: string;
  /** It has text and floats above something else. dialog: a dialog, fixed: stays in place when scrolling, placed: given a position. */
  float?: 'dialog' | 'fixed' | 'placed';
  /** The ids of the lines it covers. */
  covers?: string[];
  /** Some words are not wrapped in an inner element: the outer element of "<b>Apple</b> was removed". */
  prose?: boolean;
  /** The text drawn in a field or select box: the value, the chosen option or the placeholder. With hint, it is the placeholder. */
  drawn?: string;
  hint?: boolean;
  value?: string;
  bounds: Rect;
  /** People can see it. Also true for elements that need scrolling. Whether something covers it is not considered. */
  visible: boolean;
  /** Why it is not visible. Only set if the driver knows. */
  hiddenBy?: 'cut' | 'faint' | 'empty';
  /** Not visible, but it can be tapped. If it is transparent, the driver checks whether it appears when the mouse is over it, and then taps. */
  faint?: boolean;
  enabled: boolean;
  editable: boolean;
  /** Elements that are not supported yet. choose: a select box and its options, upload: a file field. */
  unsupported?: 'choose' | 'upload';
  checked?: boolean;
  focused?: boolean;
  /** Inside an animation that repeats forever. It can move even when the screen counts as settled. */
  moving?: boolean;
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
  viewport: Rect;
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

/** Whether an element receives touches. If it cannot be known, the answer is unknown instead of a guess. */
export type Reception =
  | { kind: 'yes' }
  | { kind: 'blocked'; by: string }
  | { kind: 'unknown'; why: string };

/** refused: this value cannot go into this element. Trying again will not help. */
export type Outcome =
  /** Only set if what went into the field differs from what was written. For a password field, one dot per character. */
  | { kind: 'yes'; got?: string; /** Some of the written text is missing. */ lost?: boolean }
  | Exclude<Reception, { kind: 'yes' }>
  | { kind: 'refused'; why: string };

/** Code inside the page or device does not write messages. It only sends the reason, and the driver turns it into the chosen language. */
export type Cause = keyof Messages['cause'];
export interface Told { kind: 'blocked' | 'unknown' | 'refused'; cause: Cause; what?: string }

/** Whether an element is completely covered by something else. unsure means that we cannot tell whether it shows through. */
export interface Inspection { covered: 'no' | 'yes' | 'unsure'; /** What covers it. Only set if the driver knows. */ by?: string; /** Not known because that place is moving. We can tell once it stops. */ moving?: boolean; /** Not known because it is outside the screen. We can tell once it is scrolled into view. */ far?: boolean; /** By calculation, no scrolling can bring it into the screen. */ unreached?: boolean }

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
  /** The answer has started to arrive but is not complete. */
  begun?: boolean;
  /** It fetched something for the screen itself, such as a script or a new page. */
  file?: boolean;
}

export interface DeviceEvent {
  at: number;
  source: 'app' | 'network' | 'device';
  level: 'info' | 'error';
  message: string;
  /** The text of an alert or confirm dialog opened by the app. */
  dialog?: string;
}

export interface AppTarget {
  web?: { url: string };
  android?: { package: string; activity?: string; apk?: string };
  ios?: { bundleId: string; app?: string };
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
export interface Driver {
  readonly platform: Platform;
  open(app: AppTarget, options: OpenOptions): Promise<void>;
  close(): Promise<void>;
  /**
   * Reads the screen. Two snapshots in a row must be at least one frame apart.
   * With settleMs, it keeps reading for up to that long until two frames in a row are the same and the server requests
   * that started after the action are done, and returns only the last screen.
   */
  snapshot(settleMs?: number): Promise<Snapshot>;
  /** Returns as soon as the screen changes after revision. If it already has, it does not wait. */
  waitForChange(since: number, timeoutMs: number): Promise<'changed' | 'timeout'>;
  /**
   * Checks whether the element receives touches at that point and, if nothing is in the way, taps right away.
   * If the screen changes in between so that another element would be tapped, it stops and returns blocked.
   */
  press(node: string, at: Point, holdMs: number): Promise<Reception>;
  /**
   * Looks closely at whether each element is covered. Elements that scrolling would uncover do not count as covered.
   * With part text the text has to show; with any it is enough if some part of the element shows.
   */
  inspect(nodes: string[], part: 'text' | 'any'): Promise<Inspection[]>;
  /** Lists the boxes that can be scrolled now, widest first. Without this, only the middle of the screen is scrolled. */
  rolls?(): Promise<Roll[]>;
  /** The element that took the last scroll instead of the box, such as a map that zooms. After asking, rolls lists places outside that element first. */
  swallowed?(): Promise<string | undefined>;
  /** Scrolls an element from outside the screen into view. */
  reveal(node: string): Promise<void>;
  /** Text only goes into node. If the focus is somewhere else, it types nothing and returns blocked. */
  perform(input: Input): Promise<Outcome>;
  /** Takes a picture with the text of the elements in mask hidden. If it cannot confirm that they are hidden, it throws an error instead of returning the picture. */
  screenshot(mask: string[]): Promise<Uint8Array>;
  events(): DeviceEvent[];
  /** Requests sent since the app was opened, without images and analytics signals. Missing for drivers that cannot see the traffic. */
  calls?(): Call[];
}
