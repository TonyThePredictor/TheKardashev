// Client for bench/server.mjs.
//   node bench/play.mjs <tool> '<json input>'
//   node bench/play.mjs metrics | tools | finish | gym | note "text" | screenshot file.png   (gym: the gym server's goal and progress)
//   node bench/play.mjs help mine        (a tool's description and arguments)
//   node bench/play.mjs mine '{"x":1,"y":2}' --why "coal for the boilers"   (a short reason, shown in replays)
const argv = process.argv.slice(2), wi = argv.indexOf('--why'), why = wi >= 0 ? argv.splice(wi, 2)[1] : undefined;
const [op, a] = argv, port = process.env.BENCH_PORT || 7311;
// help with no tool lists the tools
const body = ['metrics', 'tools', 'finish', 'gym'].includes(op) || (op === 'help' && !a) ? { op: op === 'help' ? 'tools' : op } : op === 'help' ? { op, tool: a.startsWith('kardashev_') ? a : 'kardashev_' + a } : op === 'note' ? { op, text: a } : op === 'screenshot' ? { op, file: a }
  : { tool: op.startsWith('kardashev_') ? op : 'kardashev_' + op, input: a ? JSON.parse(a) : {}, ...(why ? { why } : {}) };
const r = await fetch(`http://127.0.0.1:${port}`, { method: 'POST', body: JSON.stringify(body) });
const j = await r.json();
// the headline: the one thing not to miss (bench/present.mjs)
if (j && j.headline) { console.log(j.headline); delete j.headline; }
if (j && Array.isArray(j.map)) { console.log(j.map.join('\n')); delete j.map; }
console.log(JSON.stringify(j));
