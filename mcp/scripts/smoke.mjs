// End-to-end check with the real MCP client: list tools, play a few actions,
// take a screenshot (it must cost no game time), finish, and replay the log.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runs = fs.mkdtempSync(path.join(os.tmpdir(), 'kardashev-runs-'));
const transport = new StdioClientTransport({ command: process.execPath, args: [path.join(PKG, 'server.mjs'), '--scenario', 'smoke', '--runs', runs], env: { ...process.env }, stderr: 'inherit' });
const client = new Client({ name: 'kardashev-smoke', version: '1.0.0' });
await client.connect(transport);
const ok = (c, msg) => { if (!c) { console.error('FAIL: ' + msg); process.exit(1); } console.log('ok  ' + msg); };
const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); const t = r.content.find(c => c.type === 'text' && c.text.startsWith('{')); return { r, j: t ? JSON.parse(t.text) : null }; };

const { tools } = await client.listTools();
ok(tools.length > 40, `${tools.length} tools listed`);
const mine = tools.find(t => t.name === 'kardashev_mine');
ok(mine && mine.inputSchema && mine.inputSchema.properties && Object.keys(mine.inputSchema.properties).length, 'kardashev_mine has a full input schema: ' + Object.keys(mine.inputSchema.properties).join(', '));
ok(tools.some(t => t.name === 'kardashev_wait') && tools.some(t => t.name === 'kardashev_finish_run'), 'wait and run tools present');
const g = { r: await client.callTool({ name: 'kardashev_guide', arguments: {} }) }; ok(g.r.content[0].text.startsWith('# The Kardashev'), 'guide served');
const st = await call('kardashev_state'); ok(st.j && st.j.ok !== false, 'state works; ' + st.j._bench);
const look = await call('kardashev_look', { radius: 6 }); ok(look.r.content.length === 2 && look.r.content[1].text.includes('\n'), 'look returns a text map');
const s0 = (await call('kardashev_run_status')).j;
const shot = await client.callTool({ name: 'kardashev_screenshot', arguments: {} });
ok(shot.content[0].type === 'image' && shot.content[0].data.length > 10000, 'screenshot is an image (' + Math.round(shot.content[0].data.length * 3 / 4 / 1024) + ' KB)');
const s1 = (await call('kardashev_run_status')).j;
ok(s1.gameSeconds === s0.gameSeconds && s1.actions === s0.actions, 'screenshot and status cost no game time and no actions');
const w = await call('kardashev_wait', { seconds: 30 }); ok(w.j.ok && w.j.waited === 30, 'wait 30 s advances the clock: ' + w.j._bench);
const bad = await call('kardashev_mine', { nope: 1 }); ok(bad.r.isError === true, 'a failed action is flagged as an error: ' + bad.j.error);
const b = await call('kardashev_batch', { steps: [{ tool: 'state' }, { tool: 'wait', input: { seconds: 5 } }] }); ok(b.j.ok && b.j.ran === 2, 'batch with a wait step');
const fin = await call('kardashev_finish_run'); ok(fin.j.score >= 0 && fs.existsSync(fin.j.log), `finished: score ${fin.j.score}, ${fin.j.actions} actions, log ${path.basename(fin.j.log)}`);
const after = await call('kardashev_state'); ok(after.r.isError, 'game tools refuse after the finish');
const nr = await call('kardashev_new_run', { scenario: 'sandbox' }); ok(nr.j.ok && nr.j.scenario === 'sandbox', 'new run in sandbox');
const st2 = await call('kardashev_run_status'); ok(st2.j.gameSeconds < 1 && st2.j.actions === 0, 'fresh run starts at time 0');
await client.close();
console.log('log: ' + fin.j.log);
