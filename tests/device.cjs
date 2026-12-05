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
  closed = false;
while (s.index < s.steps.length) {
  model.advance(s, 0.125);
  visited.add(s.plate);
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
assert.equal(s.plate, "3-1");
assert.equal(s.cycle, 2);
assert.ok(closed && shaking && visited.has("grip"));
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
    assert.ok(
      Math.abs(
        motion.arms.grip[1] -
          model.seat(motion.plate, "reaction")[1] -
          (motion.gripHeight - 2),
      ) < 1e-8,
    );
  }
  if (phase.title.startsWith("抓手"))
    assert.deepEqual([...motion.arms.flex], parked);
}
assert.equal(attachments, 3);
console.log("PASS grip-plane contact, jaw ownership and independent parking");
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
