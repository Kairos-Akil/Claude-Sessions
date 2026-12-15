// What Claude's work would cost at API prices, per reply. The prices are Claude Code's own (its built-in model catalog,
// copied from Claude Code 2.1.322 in December 2026): they match the costs Claude Code itself records to the cent.
// Prices change now and then: update this table when they do (the page says which version the prices are from).
// Per model, dollars per million tokens: [input, output, cache write 5 min, cache write 1 hour, cache read, per web search,
// and for some models a dearer tier above a prompt size: [above tokens, input, output, write 5m, write 1h, read]]
const { BUILT_FOR } = require('./claude-version.cjs');
const PRICES_AS_OF = `Claude Code ${BUILT_FOR}, December 2026`;
const PRICES = {
  "claude-3-5-haiku": [0.8,4,1,1.6,0.08,0.01],
  "claude-haiku-4-5": [1,5,1.25,2,0.1,0.01],
  "claude-haiku-5-5": [0.1,0.5,0.125,0.2,0.01,0.01,[100000,0.5,2.5,0.625,1,0.05]],
  "claude-3-5-sonnet": [3,15,3.75,6,0.3,0.01],
  "claude-3-7-sonnet": [3,15,3.75,6,0.3,0.01],
  "claude-sonnet-4-0": [3,15,3.75,6,0.3,0.01],
  "claude-sonnet-4-5": [3,15,3.75,6,0.3,0.01],
  "claude-sonnet-4-6": [3,15,3.75,6,0.3,0.01],
  "claude-sonnet-5": [2,10,2.5,4,0.2,0.01],
  "claude-sonnet-5-5": [2,10,2.5,4,0.1,0.01],
  "claude-opus-4-0": [15,75,18.75,30,1.5,0.01],
  "claude-opus-4-1": [15,75,18.75,30,1.5,0.01],
  "claude-opus-4-5": [5,25,6.25,10,0.5,0.01],
  "claude-opus-4-6": [5,25,6.25,10,0.5,0.01],
  "claude-opus-4-7": [5,25,6.25,10,0.5,0.01],
  "claude-opus-4-8": [5,25,6.25,10,0.5,0.01],
  "claude-opus-5": [5,25,6.25,10,0.5,0.01],
  "claude-opus-5-5": [4,20,5,8,0.2,0.01],
  "claude-fable-5": [10,50,12.5,20,1,0.01],
  "claude-fable-5-1": [10,50,12.5,20,0.25,0.01],
  "claude-fable-5-2": [8,40,10,16,0.2,0.01],
  "claude-mythos-5": [10,50,12.5,20,1,0.01],
  "claude-mythos-5-1": [10,50,12.5,20,0.25,0.01],
  "claude-mythos-5-2": [8,40,10,16,0.2,0.01],
};
// A model id as it appears in a transcript ("claude-haiku-4-5-20251001", "claude-opus-5-5"): the longest catalog id it starts with
const ids = Object.keys(PRICES).sort((a, b) => b.length - a.length);
const found = new Map();
function priceOf(model) {
  if (!found.has(model)) found.set(model, ids.find(id => model === id || model.startsWith(id + '-') || model.includes(id)) || null);
  const id = found.get(model); return id ? PRICES[id] : null;
}
// One reply's usage → dollars, the way Claude Code adds it up (1-hour cache writes cost more; replies processed in
// the US cost 10% more; some models charge more above a prompt size)
// Split by what it paid for: [new input, cache write, cache read, output, web searches]
function costParts(model, u) {
  let p = priceOf(model); if (!p || !u) return [0, 0, 0, 0, 0];
  const inp = u.input_tokens || 0, cr = u.cache_read_input_tokens || 0, cw = u.cache_creation_input_tokens || 0;
  const cw1 = Math.min(cw, u.cache_creation?.ephemeral_1h_input_tokens || 0);
  if (p[6] && inp + cr + cw > p[6][0]) p = [...p[6].slice(1), p[5]]; // the dearer tier, same order
  const [pin, pout, pw5, pw1, pr, pweb] = p, us = u.inference_geo === 'us' ? 1.1 : 1;
  return [inp * pin / 1e6, ((cw - cw1) * pw5 + cw1 * pw1) / 1e6, cr * pr / 1e6, (u.output_tokens || 0) * pout / 1e6, (u.server_tool_use?.web_search_requests || 0) * pweb].map(x => x * us);
}
const costOf = (model, u) => costParts(model, u).reduce((a, b) => a + b, 0);

module.exports = { PRICES_AS_OF, priceOf, costOf, costParts };
