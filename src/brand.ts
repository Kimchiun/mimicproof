/** The name of the tool is set here and nowhere else. When renaming, also change name and bin in package.json. */
export const TOOL = 'mimicproof';
/** What a user types. npx also finds the tool when it is installed in the project only. */
export const RUN = `npx ${TOOL}`;
/** The name used in sentences. */
export const PRODUCT = 'MimicProof';
export const CONFIG_FILE = `${TOOL}.config.yaml`;
/** The lowest Node version it runs on. Must match engines in package.json. */
export const NODE = '22.18';
export const OUTPUT_DIR = `.${TOOL}`;
/** Reports for people. Unlike OUTPUT_DIR it is not hidden, so that it is easy to find. */
export const REPORT_DIR = `${TOOL}-report`;
