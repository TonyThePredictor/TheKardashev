// Client for bench/server.mjs.
//   node bench/play.mjs <tool> '<json input>'
//   node bench/play.mjs metrics | tools | finish | note "text" | screenshot file.png
//   node bench/play.mjs help mine        (a tool's description and arguments)
const [op, a] = process.argv.slice(2), port = process.env.BENCH_PORT || 7311;
const body = ['metrics', 'tools', 'finish'].includes(op) ? { op } : op === 'help' ? { op, tool: a.startsWith('kardashev_') ? a : 'kardashev_' + a } : op === 'note' ? { op, text: a } : op === 'screenshot' ? { op, file: a }
  : { tool: op.startsWith('kardashev_') ? op : 'kardashev_' + op, input: a ? JSON.parse(a) : {} };
const r = await fetch(`http://127.0.0.1:${port}`, { method: 'POST', body: JSON.stringify(body) });
const j = await r.json();
if (j && Array.isArray(j.map)) { console.log(j.map.join('\n')); delete j.map; }
console.log(JSON.stringify(j));
