/* global G, ST, BUILD, N, E, S, W, PIPE_CAP, flushNet, fluidRoom, fluidPut, fluidAvail, pickUp, rebuildAll, curWorld, OIL */
// Fluids: pipes, tunnels, tanks, one fluid to a network, and steam through pipes.
export const FLUIDS = [
  // a pump fills its pipes at 1,200 a second and stops when they are full: 100 a pipe, 25,000 a tank
  { name: 'pump-fills-pipes', run() {
    ST.yard({ power: false }); ST.put('offshore-pump', 0, 0, W); for (let i = 1; i <= 6; i++) ST.put('pipe', i, 0); ST.run(0.25);
    const net = ST.at(1, 0).fnet, part = net.amt; ST.run(5); const full = net.amt, cap = net.cap;
    const t = ST.put('storage-tank', 7, 0); ST.run(0.1); const net2 = t.fnet, cap2 = net2.cap, kept = net2.amt; ST.run(30);
    return [ST.close(part, 300, 0.1) && full === 600 && cap === 6 * PIPE_CAP && cap2 === 600 + 25000 && kept >= 600 && net2.amt === cap2 && net2.fluid === 'water', `0.25 s: ${part.toFixed(0)} (300); six pipes hold ${full} of ${cap}; with a tank ${cap2}, the water stayed (${kept.toFixed(0)}) and it filled to ${net2.amt}`];
  } },
  // cutting a network in two shares its fluid by size; joining the halves adds it back up
  { name: 'network-split-join', run() {
    ST.yard({ power: false }); for (let i = 0; i < 10; i++) ST.put('pipe', i, 0, 0, { ffl: 'water', famt: 60 }); rebuildAll();
    const whole = ST.at(0, 0).fnet.amt; ST.P.remove(ST.at(4, 0)); rebuildAll(); const a = ST.at(0, 0).fnet.amt, b = ST.at(9, 0).fnet.amt;
    ST.put('pipe', 4, 0); rebuildAll(); const joined = ST.at(0, 0).fnet.amt, one = ST.at(0, 0).fnet === ST.at(9, 0).fnet;
    return [whole === 600 && ST.close(a, 240, 0.001) && ST.close(b, 300, 0.001) && ST.close(joined, 540, 0.001) && one, `600 in ten pipes; one pipe out: ${a.toFixed(0)} + ${b.toFixed(0)} (its own 60 goes with it); joined again: ${joined.toFixed(0)}`];
  } },
  // a network holds one fluid: a second fluid finds no room until the pipes are flushed
  { name: 'one-fluid-per-network', run() {
    ST.yard(); G.tech.done['oil-wells'] = true; const P = ST.P; P.ore[P.idx(ST.X0 + 5, ST.Y0 + 5)] = OIL; P.amt[P.idx(ST.X0 + 5, ST.Y0 + 5)] = 9000;
    const w = ST.put('oil-well', 4, 4); for (let i = 7; i <= 9; i++) ST.put('pipe', i, 5, 0, { ffl: 'water', famt: 10 }); ST.power(w); ST.run(3);
    const st = w.status, net = ST.at(7, 5).fnet, fl = net.fluid, amt = net.amt; flushNet(net); ST.run(3);
    return [st === 'blocked' && fl === 'water' && ST.close(amt, 30, 0.001) && net.fluid === 'crude' && net.amt > 20, `a well beside water pipes: ${st}, the pipes still hold ${amt.toFixed(0)} ${fl}; flushed: ${net.amt.toFixed(0)} ${net.fluid}`];
  } },
  // pipe tunnels pair along their line up to 10 tiles apart, under anything, and join nothing sideways
  { name: 'pipe-tunnel', run() {
    ST.yard({ power: false }); ST.put('offshore-pump', 0, 0, W); ST.put('pipe', 1, 0); const a = ST.put('pipe-tunnel', 2, 0, E); ST.belts(5, -1, S, 4); const b = ST.put('pipe-tunnel', 12, 0, E); const end = ST.put('pipe', 13, 0);
    const side = ST.put('pipe', 2, 1), over = ST.put('pipe', 7, 1); ST.run(2);
    const far = ST.put('pipe-tunnel', 2, 5, E), far2 = ST.put('pipe-tunnel', 13, 5, E); rebuildAll();
    return [a.mate === b && end.fnet === ST.at(1, 0).fnet && end.fnet.amt > 100 && side.fnet !== a.fnet && over.fnet !== a.fnet && !side.fnet.amt && !far.mate && !far2.mate, `10 apart: paired ${a.mate === b}, water at the far end ${end.fnet.amt.toFixed(0)}; a pipe beside the mouth joined: ${side.fnet === a.fnet}; 11 apart: paired ${!!far.mate}`];
  } },
  // a boiler fed through pipes drinks 6 water a second at full steam, and engines can stand away on a steam pipe
  { name: 'steam-through-pipes', run() {
    ST.yard({ power: false }); G.tech.done['electric-smelting'] = true;
    ST.put('offshore-pump', 0, 0, W); ST.put('pipe', 1, 0); ST.put('pipe', 2, 0); const bo = ST.put('boiler', 3, 0); bo.fuel = { item: 'coal', n: 50 };
    ST.put('pipe', 4, 2); ST.put('pipe', 4, 3); const e1 = ST.put('steam-engine', 4, 4), e2 = ST.put('steam-engine', 2, 4); ST.put('pole', 4, 7); ST.put('pole', 7, 8);
    const fs = []; for (let i = 0; i < 10; i++) { const f = ST.put('electric-furnace', 8 + i * 3, 5); f.inp = { item: 'iron-ore', n: 50 }; fs.push(f); ST.put('pole', 9 + i * 3, 8); }
    ST.run(5); const cap = curWorld().nets.get(fs[0].net).cap, w0 = G.flow ? 0 : 0; const pumpTouch = bo.pumpTouch;
    // stop the pump: the two water pipes (200) last 200 / 6 = 33 s at full load
    ST.P.remove(ST.at(0, 0)); rebuildAll(); const net = ST.at(1, 0).fnet, had = net.amt; const dry = ST.until(() => bo.status === 'nowater', 80);
    return [!pumpTouch && e1.boiler === bo && e2.boiler === bo && cap === 1.8e6 && ST.close(dry, had / 6, 0.08), `engines on the boiler: ${bo.engines.length}, ${cap / 1e6} MW; pump gone: ${had.toFixed(0)} water lasted ${dry.toFixed(1)} s at full load (${(had / 6).toFixed(1)})`];
  } },
  // a chemical machine never pushes its product into the pipe it drinks from
  { name: 'outputs-avoid-inputs', run() {
    ST.yard(); G.tech.done['oil-processing'] = true; const v = ST.put('reactor-vat', 6, 4, 0, { recipe: 'tar-cracking' });
    const tar = ST.put('storage-tank', 3, 4, 0, { ffl: 'tar', famt: 400 }), wat = ST.put('storage-tank', 9, 4, 0, { ffl: 'water', famt: 300 }); ST.power(v); ST.run(10);
    const st1 = v.status; const out = ST.put('storage-tank', 6, 1); ST.run(10);
    return [st1 === 'fullpipe' && out.fnet.fluid === 'naphtha' && out.fnet.amt >= 30 && tar.fnet.fluid === 'tar' && wat.fnet.fluid === 'water', `no pipe for the naphtha: ${st1}; given a tank: ${out.fnet.amt.toFixed(0)} ${out.fnet.fluid}; inputs unspoiled: ${tar.fnet.fluid}, ${wat.fnet.fluid}`];
  } },
  // oil to plastic, end to end: well > distiller > vat, with the spare fractions stored
  { name: 'oil-chain', run() {
    ST.yard({ w: 40, h: 24 }); ST.techs('oil-wells', 'oil-processing'); const P = ST.P; P.ore[P.idx(ST.X0 + 2, ST.Y0 + 6)] = OIL; P.amt[P.idx(ST.X0 + 2, ST.Y0 + 6)] = 12000;
    const w = ST.put('oil-well', 1, 5); ST.put('pipe', 4, 6); const d = ST.put('distiller', 5, 5, 0, { recipe: 'crude-distill' });
    const gasT = ST.put('storage-tank', 9, 5), tarT = ST.put('storage-tank', 5, 9), napT = ST.put('storage-tank', 5, 2);
    // the gas tank feeds a vat on its far side
    const v = ST.put('reactor-vat', 12, 5, 0, { recipe: 'plastic' }); v.inv.coal = 2 * 3 + 30; ST.power(w, d, v); ST.run(120);
    const fl = [gasT, tarT, napT].map(t => t.fnet.fluid).sort().join();
    return [fl === 'gas,naphtha,tar' && v.out && v.out.item === 'plastic' && v.out.n >= 40 && G.stats.fluids.crude > 1000 && G.stats.assembled.plastic === v.out.n, `fractions in three tanks: ${fl}; plastic made in 2 minutes: ${v.out ? v.out.n : 0}; crude pumped ${G.stats.fluids.crude.toFixed(0)}`];
  } },
  // the Gas venting shortcut lets a distiller run with a full tank, at a price in climate
  { name: 'venting', run() {
    const go = vent => { ST.fresh(); ST.yard(); ST.techs('oil-processing'); if (vent) G.tech.done['gas-venting'] = true; const d = ST.put('distiller', 6, 5, 0, { recipe: 'crude-distill' }); ST.put('storage-tank', 3, 5, 0, { ffl: 'crude', famt: 20000 });
      ST.put('pipe', 10, 5, 0, { ffl: 'gas', famt: 100 }); ST.put('storage-tank', 6, 2); ST.put('storage-tank', 6, 9); ST.power(d); ST.run(60); return { st: d.status, made: G.stats.fluids ? G.stats.fluids.tar || 0 : 0, lost: 20000 - ST.at(3, 5).fnet.amt - (d.fbuf ? d.fbuf.crude || 0 : 0), climate: curWorld().climate || 0 }; };
    const a = go(false), b = go(true);
    return [a.st === 'fullpipe' && a.made === 0 && a.lost === 0 && b.st === 'working' && b.made >= 250 && b.climate > a.climate, `gas pipe full: ${a.st}, tar made ${a.made}, crude used up ${a.lost}; with Gas venting: ${b.st}, tar ${b.made}, climate damage ${b.climate.toFixed(4)} against ${a.climate.toFixed(4)}`];
  } },
];
