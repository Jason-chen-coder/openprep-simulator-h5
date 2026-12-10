const { readFileSync } = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const model = vm.runInNewContext(
  ["data/device.js", "src/device-model.js"]
    .map((p) => readFileSync(p, "utf8"))
    .join("\n") + "\nDeckModel",
);
const rows = Array.from({ length: 8 }, (_, i) => ({
  enabled: i !== 4,
  srcCol: (i % 2) + 1,
  dstCol: 3,
  volume: 20 + i,
}));
const s = model.make(rows),
  visited = new Set();
let shaking = false,
  closed = false,
  scanned = false;
assert.equal(s.plate, "s-5:1");
while (s.index < s.steps.length) {
  model.advance(s, 0.125);
  visited.add(s.plate);
  if (s.scanning) scanned = true;
  if (s.rpm > 0) {
    assert.equal(s.plate, "2-2");
    shaking = true;
  }
  if (s.cycle && s.lid === 0) {
    assert.equal(s.plate, "4-1");
    closed = true;
  }
  for (const c of s.channels) assert.equal(c.src + c.liquid + c.dst, 100);
}
assert.equal(s.removed.length, 7);
assert.equal(s.plate, "s-5:1");
assert.equal(s.scannedBarcode, "P01-S5L1");
assert.equal(s.scanning, false);
assert.equal(s.cycle, 2);
assert.ok(closed && shaking && scanned && visited.has("grip") && visited.has("3-1") && visited.has("s-5:1"));
for (const c of s.channels) {
  assert.equal(c.dst, c.enabled ? c.volume : 0);
  assert.equal(c.tip, false);
}
console.log(
  "PASS channel routing, conservation, gripper ownership, shaker and PCR lifecycle",
);
const shared = rows.map((r, i) => ({
  ...r,
  enabled: i < 2,
  sourceWell: "G5",
  destWell: "B4",
  volume: 30,
}));
const t = model.make(shared);
model.advance(t, 999);
assert.equal(t.channels[0].src, 40);
assert.equal(t.channels[1].dst, 60);
assert.throws(
  () => model.make(shared.map((r) => ({ ...r, volume: 80 }))),
  /源板 G5/,
);
console.log("PASS shared wells and aggregate preflight");
const motion = model.make(rows);
let attachments = 0;
for (const phase of motion.steps) {
  const before = motion.plate,
    parked = [...motion.arms.flex];
  model.advance(motion, phase.duration);
  if (before !== "grip" && motion.plate === "grip") {
    assert.equal(motion.jaw, 0);
    attachments++;
  }
  if (before === "grip" && motion.plate !== "grip") {
    assert.equal(motion.jaw, 1);
    const isStackTarget = Boolean(model.parseStackLoc(motion.plate));
    const expectedY =
      model.locationSeat(motion.plate, "reaction")[1] +
      (isStackTarget ? motion.gripHeight : motion.gripHeight - 2);
    assert.ok(Math.abs(motion.arms.grip[1] - expectedY) < 1e-8);
  }
  if (phase.title.startsWith("抓手") || phase.title.startsWith("出料") || phase.title.startsWith("回堆栈"))
    assert.deepEqual([...motion.arms.flex], parked);
}
assert.equal(attachments, 4);
console.log("PASS grip-plane contact, jaw ownership, stack scan/unload/return and independent parking");
const spread = rows.map((r, i) => ({
  ...r,
  enabled: i < 4,
  sourceWell: (i < 4 ? "ACEG"[i] : "ABCDEFGH"[i]) + "1",
  destWell: "ABCDEFGH"[i] + "2",
}));
const independent = model.make(spread);
for (const action of independent.steps) {
  model.advance(independent, action.duration);
  if (action.title.startsWith("吸液 · CH")) {
    assert.deepEqual([...independent.lanes].map(mm => Math.round(mm*1e6)/1e6), [0, 18, 36, 54, 63, 72, 81, 90]);
    assert.ok(independent.nozzleZ.slice(0, 4).every((z) => z < model.parkHeight));
    assert.ok(independent.nozzleZ.slice(4).every((z) => z === model.parkHeight));
  }
  if (action.title.startsWith("排液 · CH"))
    assert.deepEqual([...independent.lanes].map(mm => Math.round(mm*1e6)/1e6), [0, 9, 18, 27, 36, 45, 54, 63]);
}
assert.throws(
  () =>
    model.make(
      spread.map((r, i) => (i === 0 ? { ...r, sourceWell: "H1" } : r)),
    ),
  /间距不可达/,
);
console.log("PASS variable pitch, idle-channel clearance and independent Z");
const uneven=model.make(spread.map((r,i)=>({...r,sourceWell:(i<4?'ABDG'[i]:'ABCDEFGH'[i])+'1',bottomClearance: i<4?[2,5,3,6][i]:2})));
for(const action of uneven.steps){model.advance(uneven,action.duration);if(action.title.startsWith('吸液 · CH')){assert.deepEqual([...uneven.lanes.slice(1,4)].map((v,i)=>Math.round(v-uneven.lanes[i])),[9,18,27]);assert.deepEqual([...uneven.nozzleZ.slice(0,4)].map(v=>Math.round(v-uneven.nozzleZ[0])),[0,3,1,4]);}}
console.log('PASS unequal simultaneous pitch and per-channel depth');
const device = vm.runInNewContext(readFileSync("data/device.js", "utf8") + "\nDEVICE");
const stackKeys = Object.keys(device.stacks);
assert.deepEqual(stackKeys, ["s-1", "s-2", "s-3", "s-4", "s-5"]);
for (const key of stackKeys) {
  assert.equal(model.isStack(key), true);
  const bay = device.stacks[key];
  const spec = device.stackTypes[bay.type];
  assert.ok(spec && spec.layers >= 2 && spec.layerHeight > 0);
  const [x, y, z] = model.stackCenter(key);
  assert.equal(y, 150.5);
  assert.ok(z < -6.35, `stack ${key} must sit behind Pos 1`);
  for (let layer = 1; layer <= spec.layers; layer++) {
    const seat = model.stackLayerSeat(key, layer);
    assert.ok(Math.abs(seat[1] - (y + spec.layerHeight * (layer - 1))) < 1e-6);
    const item = bay.labwares[String(layer)];
    if (item) {
      const h = device.defs[item.type].dimensions.zDimension;
      assert.ok(h <= spec.maxLabwareHeight, `${key} L${layer} labware height ${h} exceeds ${spec.maxLabwareHeight}`);
    }
  }
}
assert.deepEqual(stackKeys.map(k => device.stacks[k].x), [200, 314, 428, 542, 656]);
for (let i = 1; i < stackKeys.length; i++)
  assert.equal(device.stacks[stackKeys[i]].x - device.stacks[stackKeys[i - 1]].x, 114, "stack bays must be flush (114 mm pitch)");
{
  const run = model.make(rows);
  for (const phase of run.steps) {
    model.advance(run, phase.duration);
    const [gx, , gz] = run.arms.grip;
    const rotating = Math.abs(run.gripR) > 1e-6 && Math.abs(run.gripR + Math.PI / 2) > 1e-6;
    if (rotating) assert.ok(gz >= 78, `gripper rotating too close to stacker (z=${gz})`);
    if (gz < -24) {
      assert.ok(Math.abs(run.gripR + Math.PI / 2) < 1e-6, "gripper inside stacker envelope must face the stacker");
      assert.ok(device.stacks && stackKeys.some(k => Math.abs(device.stacks[k].x - gx) < 1e-6), "gripper inside stacker envelope must align to a bay");
    }
  }
}
console.log("PASS 5-bay stacker topology, layer heights and labware clearance");
assert.equal(model.baseKey(model.stations.deep), "high");
assert.ok(Math.abs(model.seat(model.stations.deep, "deepAdapter")[1] - 80.6) < 1e-6);
assert.ok(Math.abs(model.seat(model.stations.deep, "deepPlate")[1] - 84.4) < 1e-6);
console.log("PASS 1-3 high carrier + deepwell adapter + 1.3 mL deepwell plate stacking");
