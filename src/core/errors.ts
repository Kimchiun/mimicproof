/** Thrown when a run stops without having checked the app. It does not mean that something is wrong with the app. */
export class NotTested extends Error {}
/** The environment kept the run from going on. */
export class EnvironmentError extends NotTested { override name = 'EnvironmentError'; }
/** The server answered, but the app does not open. Look at the app, not at the environment. */
export class OpenFailure extends Error { override name = 'OpenFailure'; }
/** An error inside the tool. It says nothing about whether the app has a problem. */
export class ToolError extends Error { override name = 'ToolError'; }
/** The test is written wrong. */
export class UsageError extends NotTested { override name = 'UsageError'; }
/** The app asks something in a window of the browser, and nothing on the page answers until that is done. The message says what to add to the test. */
export class Asked extends UsageError {}
