// The Claude Code version this app was last checked against: the price list (prices.cjs), the list of settings on the
// Setup page (public/js/setup.js), the words for a finished turn (public/js/transcript.js) and the transcript entries it
// reads. After checking a newer Claude Code, raise it here and CLAUDE_CODE in public/js/core.js (a test checks both match).
// The About page compares it with the version you use, which Claude Code writes into every transcript line.
const BUILT_FOR = '2.1.322';

// This app's own version (MAJOR.MINOR.PATCH): a fix raises the last number (1.0.1), a new feature the middle one
// (1.1.0), a change in how it's used the first one (2.0.0). Tag a release on GitHub with it: git tag v1.0.0
// Not the same as UI_VERSION in server.cjs, which only tells an open page that the server changed under it.
const APP_VERSION = '1.0.0';
module.exports = { BUILT_FOR, APP_VERSION };
