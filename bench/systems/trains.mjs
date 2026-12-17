/* global G, ST, BUILD, N, E, S, W, placeTrain, trainTiles, trainsOn, wireToggle, semaState, stopsOf */
// Trains: rails, stations, loading at a stop, fuel, and semaphores keeping trains apart.
export const TRAINS = [
  // a train runs station to station, and inserters load it at one and empty it at the other
  { name: 'train-hauls', run() {
    ST.yard({ w: 40, h: 14 }); ST.techs('railways', 'locomotives'); for (let i = 0; i < 30; i++) ST.put('rail', i, 5);
    ST.put('train-stop', 5, 4); ST.put('train-stop', 24, 4); const t = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 5, E); t.fuel = { item: 'coal', n: 50 };
    // station 1 (west end): the train stands with wagons at 6 and 7; at station 2 they stand at 23 and 22, and the wagon loaded at 6 is the one at 22
    const src = ST.put('chest', 6, 7); src.inv['iron-plate'] = 200; const i1 = ST.put('fast-inserter', 6, 6, N), i2 = ST.put('fast-inserter', 22, 6, S), dst = ST.put('chest', 22, 7); G.tech.done['fast-inserter'] = true; ST.power(i1, i2);
    let overlap = 0; const trips = () => ST.events('trainstop').length; ST.until(() => trips() >= 6, 600);
    const moved = dst.inv['iron-plate'] || 0;
    return [trips() >= 6 && moved > 20 && ST.total('iron-plate') === 208 && !overlap, `${trips()} stops made; ${moved} plates went from the west chest to the east chest; plates in the world: ${ST.total('iron-plate') - 8} of 200`];
  } },
  // a train waits while it is being loaded, 4 s after the last item, and 30 s at most
  { name: 'train-waits-for-loading', run() {
    ST.yard({ w: 40, h: 14 }); for (let i = 0; i < 30; i++) ST.put('rail', i, 5); ST.put('train-stop', 5, 4); ST.put('train-stop', 24, 4);
    const t = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 5, E); t.fuel = { item: 'coal', n: 50 };
    ST.until(() => t.state === 'stopped', 60); const idle = ST.until(() => t.state !== 'stopped', 60);
    // at the east station a slow inserter keeps trickling plates in: the train stays, but not past 30 s
    const src = ST.put('chest', 23, 7); src.inv['iron-plate'] = 400; const ins = ST.put('inserter', 23, 6, N); ST.power(ins);
    ST.until(() => t.state === 'stopped', 60); const busy = ST.until(() => t.state !== 'stopped', 90);
    return [ST.close(idle, 4, 0.1) && busy > 29 && busy < 31.5, `nothing to load: left after ${idle.toFixed(1)} s (4); loading all the while: left after ${busy.toFixed(1)} s (30 at most)`];
  } },
  // no fuel, no stations, no track to the station: the train says which
  { name: 'train-troubles', run() {
    ST.yard({ w: 40, h: 14 }); for (let i = 0; i < 30; i++) ST.put('rail', i, 5); const t = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 5, E);
    ST.run(2); const none = t.state; ST.put('train-stop', 5, 4); ST.put('train-stop', 24, 4); ST.run(3); const cold = t.state, moved = t.v;
    t.fuel = { item: 'wood', n: 5 }; ST.run(1); const going = t.state;
    const off = placeTrain(ST.P, ST.X0 + 2, ST.Y0 + 9, E), short = (() => { for (let i = 0; i < 4; i++) ST.put('rail', i, 9); return placeTrain(ST.P, ST.X0 + 3, ST.Y0 + 9, E); })();
    for (let i = 4; i < 10; i++) ST.put('rail', i, 9); const other = placeTrain(ST.P, ST.X0 + 8, ST.Y0 + 9, E); other.fuel = { item: 'coal', n: 5 }; ST.run(5);
    return [none === 'nostop' && cold === 'nofuel' && moved === 0 && going === 'moving' && !off && !short && other.state === 'nopath', `no stations: ${none}; no fuel: ${cold}; wood in the tender: ${going}; placed off the rails: ${!!off}; on 4 rails (needs 5): ${!!short}; on a line with no station: ${other.state}`];
  } },
  // two trains on one loop with semaphores: ten minutes, both keep calling at stations, and never share a tile
  { name: 'semaphores-keep-apart', run() {
    ST.yard({ w: 44, h: 22 }); ST.techs('railways', 'locomotives', 'rail-semaphores');
    for (let i = 0; i <= 30; i++) { ST.put('rail', i, 2); ST.put('rail', i, 14); } for (let j = 3; j <= 13; j++) { ST.put('rail', 0, j); ST.put('rail', 30, j); }
    ST.put('train-stop', 15, 1); ST.put('train-stop', 15, 15);
    for (const [x, y, d] of [[8, 1, S], [22, 1, S], [8, 15, N], [22, 15, N], [1, 8, W], [29, 8, E]]) ST.put('semaphore', x, y, d);
    const a = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 2, E), b = placeTrain(ST.P, ST.X0 + 18, ST.Y0 + 14, W); a.fuel = { item: 'coal', n: 50 }; b.fuel = { item: 'coal', n: 50 };
    let clash = 0, stuckA = 0, stuckB = 0;
    for (let i = 0; i < 600 * 60; i++) { ST.tick(); if (i % 6 === 0) { const ta = new Set(trainTiles(a).map(p => p.join())); if (trainTiles(b).some(p => ta.has(p.join()))) clash++; } }
    const stops = ST.events('trainstop'), na = stops.filter(e => e.id === a.id).length, nb = stops.filter(e => e.id === b.id).length;
    return [!clash && na >= 8 && nb >= 8, `ten minutes: train 1 made ${na} stops, train 2 made ${nb}; moments they shared a tile: ${clash}; states ${a.state}/${b.state}`];
  } },
  // two trains head-on on a single line without signals: they turn round rather than drive through each other
  { name: 'head-on-trains', run() {
    ST.yard({ w: 44, h: 14 }); for (let i = 0; i < 40; i++) ST.put('rail', i, 5); ST.put('train-stop', 3, 4); ST.put('train-stop', 36, 4);
    const a = placeTrain(ST.P, ST.X0 + 10, ST.Y0 + 5, E), b = placeTrain(ST.P, ST.X0 + 30, ST.Y0 + 5, W); a.fuel = { item: 'coal', n: 50 }; b.fuel = { item: 'coal', n: 50 }; b.stop = 1; a.stop = 1; b.stop = 0;
    let clash = 0; for (let i = 0; i < 300 * 60; i++) { ST.tick(); if (i % 6 === 0) { const ta = new Set(trainTiles(a).map(p => p.join())); if (trainTiles(b).some(p => ta.has(p.join()))) clash++; } }
    const stops = ST.events('trainstop').length;
    return [!clash && stops >= 2, `five minutes on one line: moments they shared a tile: ${clash}; stops made: ${stops}; states ${a.state}/${b.state}`];
  } },
  // a semaphore shows busy while a train stands in the block it guards
  { name: 'semaphore-shows', run() {
    ST.yard({ w: 44, h: 14 }); for (let i = 0; i < 40; i++) ST.put('rail', i, 5); const s = ST.put('semaphore', 20, 4, S), far = ST.put('semaphore', 20, 9, N);
    const t = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 5, E); ST.run(0.1);
    return [semaState(ST.P, s) === 'busy' && semaState(ST.P, far) === 'norail', `a train in the block: ${semaState(ST.P, s)}; a semaphore with no rail beside it: ${semaState(ST.P, far)}; train ${t.state}`];
  } },
  // picking a train up (its panel or kardashev_train) returns the train, its cargo and its fuel
  { name: 'train-pickup', run() {
    ST.yard({ w: 40, h: 14 }); for (let i = 0; i < 30; i++) ST.put('rail', i, 5); ST.put('train-stop', 5, 4);
    const t = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 5, E); t.fuel = { item: 'coal', n: 7 }; t.invs[0]['iron-plate'] = 30; t.invs[1].stone = 12; G.inv = {};
    G.player.x = ST.X0 + 12; G.player.y = ST.Y0 + 7; const r = window.KARDASHEV.api.train(t.id, 'pick_up');
    return [r && r.ok !== false && G.inv['freight-train'] === 1 && G.inv['iron-plate'] === 30 && G.inv.stone === 12 && G.inv.coal === 7 && !G.trains.length, `back in pockets: ${JSON.stringify(G.inv)}; trains left ${G.trains.length}${r && r.ok === false ? '; error ' + r.error : ''}`];
  } },
];
