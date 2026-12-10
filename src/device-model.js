const DeckModel = (() => {
  const gantryLift = 125; // Places Flex-8 beam bottom (~373mm) cleanly above the 5-bay stacker (~362.5mm) matching real hardware.
  const parkHeight = 258; // Stationary 105mm CNC channel housings hang from beam bottom (~373mm) down to ~268mm; parked nozzles sit at 258mm (clearing 142mm tip rack + 44mm tip by 72mm).
  const gripParkHeight = 225;
  const { slots, defs, stacks = {}, stackTypes = {} } = DEVICE;
  const stations = {
    tips: "1-2",
    deep: "1-3",
    source: "3-2",
    reaction: "3-1",
    heat: "2-2",
    pcr: "4-1",
    trash: "4-4",
    stackPlate: "s-5:1",
  };
  const labels = {
    tips: "300 µL 吸头盒",
    deepAdapter: "96孔深孔板适配器",
    deepPlate: "96孔 1.3 mL 深孔板",
    source: "源板 S01",
    reaction: "反应板 P01",
    high: "高载架",
    low: "低载架",
    pcr: "PCR 热循环仪",
    heat: "加热振荡器",
    temp: "温控模块",
    trash: "废弃仓",
    s2: "2 层堆栈架 (s2 · 105.3 mm)",
    s3: "3 层堆栈架 (s3 · 70.8 mm)",
    s5: "5 层堆栈架 (s5 · 37.45 mm)",
  };
  const isStack = (k) => Object.hasOwn(stacks, k);
  function parseStackLoc(loc) {
    if (typeof loc !== "string" || !loc.includes(":")) return null;
    const [bay, raw] = loc.split(":");
    const layer = Number(raw);
    return isStack(bay) && Number.isInteger(layer) ? { bay, layer } : null;
  }
  function formatLoc(loc) {
    const parsed = parseStackLoc(loc);
    return parsed ? `${parsed.bay.toUpperCase()} L${parsed.layer}` : loc;
  }
  function stackCenter(k) {
    const b = stacks[k];
    return [b.x, b.y, b.z];
  }
  function stackLayerSeat(k, layer) {
    const b = stacks[k],
      t = stackTypes[b.type];
    return [b.x, b.y + t.layerHeight * (layer - 1), b.z];
  }
  function locationSeat(loc, type = "reaction") {
    const parsed = parseStackLoc(loc);
    return parsed ? stackLayerSeat(parsed.bay, parsed.layer) : seat(loc, type);
  }
  const baseKey = (k) =>
    ({
      "Temp Control Module B": "temp",
      "Heat Shaker B": "heat",
      "PCR Module B": "pcr",
      "Plate Carrier C": "high",
      "Plate Carrier D": "low",
      "Bio-waste Bin B": "trash",
    })[slots[k].carrier];
  function center(k) {
    const a = slots[k];
    return [a.AxisRight + a.Length / 2, 0, a.AxisDown + a.Width / 2];
  }
  function seat(k, type) {
    const parent = defs[baseKey(k)],
      child = defs[type === "source" ? "reaction" : type],
      p = center(k);
    if (k === stations.pcr) p[2] = slots[k].AxisDown + slots[k].Width - 52;
    if (type === "deepPlate" && k === stations.deep) {
      const adapterPos = seat(k, "deepAdapter"),
        adapterDef = defs.deepAdapter,
        off = child.stackingOffsetWithLabware?.[adapterDef.name] ?? { x: 0, y: 0, z: 0 };
      return [
        adapterPos[0] + off.x,
        adapterPos[1] + adapterDef.dimensions.zDimension + off.z,
        adapterPos[2] - off.y,
      ];
    }
    const offset = child.stackingOffsetWithLabware?.[parent.name] ??
      child.stackingOffsetWithModule?.[parent.parameters?.moduleModel] ??
      parent.defaultStackingOffset ?? { x: 0, y: 0, z: 0 };
    return [
      p[0] + offset.x,
      parent.dimensions.zDimension + offset.z,
      p[2] - offset.y,
    ];
  }
  function well(k, type, name) {
    const d = defs[type === "source" ? "reaction" : type],
      w = d.wells[name],
      s = seat(k, type);
    return [
      s[0] - d.dimensions.xDimension / 2 + w.x,
      s[1] + w.z + w.depth,
      s[2] + d.dimensions.yDimension / 2 - w.y,
    ];
  }
  function make(rows) {
    if (!rows.some((r) => r.enabled)) throw Error("请至少启用一个通道");
    for (const r of rows)
      if (
        r.enabled &&
        (!Number.isInteger(r.volume) || r.volume < 1 || r.volume > 100)
      )
        throw Error("启用通道的移液量范围为 1–100 µL");
    const channels = rows.map((r, i) => ({
      ...r,
      id: i + 1,
      bottomClearance: r.bottomClearance ?? 2,
      tip: false,
      liquid: 0,
      src: 100,
      dst: 0,
      tipWell: "ABCDEFGH"[i] + "1",
      sourceWell: r.sourceWell ?? "ABCDEFGH"[i] + r.srcCol,
      destWell: r.destWell ?? "ABCDEFGH"[i] + r.dstCol,
    }));
    const source = new Map(),
      destination = new Map(),
      demand = new Map(),
      output = new Map();
    for (const c of channels) {
      if (
        !defs.reaction.wells[c.sourceWell] ||
        !defs.reaction.wells[c.destWell]
      )
        throw Error("所选孔位不存在");
      if(c.enabled && (!Number.isFinite(c.bottomClearance) || c.bottomClearance<0 || c.bottomClearance>Math.min(defs.reaction.wells[c.sourceWell].depth,defs.reaction.wells[c.destWell].depth))) throw Error(`CH${c.id} 针尖离底高度超出孔深`);
      source.set(c.sourceWell, 100);
      destination.set(c.destWell, 0);
      if (!c.enabled) continue;
      demand.set(c.sourceWell, (demand.get(c.sourceWell) || 0) + c.volume);
      output.set(c.destWell, (output.get(c.destWell) || 0) + c.volume);
      if (demand.get(c.sourceWell) > 100)
        throw Error(`源板 ${c.sourceWell} 合计需求超过 100 µL`);
      if (
        output.get(c.destWell) >
        defs.reaction.wells[c.destWell].totalLiquidVolume
      )
        throw Error(`目的板 ${c.destWell} 超过孔容量`);
    }
    const s = {
      channels,
      plate: stations.stackPlate,
      removed: [],
      temp: 22,
      heat: 22,
      rpm: 0,
      pcr: 22,
      lid: 1,
      cycle: 0,
      tool: "flex",
      arms: { flex: [-25, parkHeight, 20], grip: [656, gripParkHeight, 83] },
      gripR: 0,
      scanning: false,
      scannedBarcode: "",
      lanes: channels.map((_, i) => i * 9),
      nozzleZ: channels.map(() => parkHeight),
      jaw: 1,
      gripHeight: 10.14,
      plateSupportY: -Infinity,
      elapsed: 0,
      discardedTips: [],
      index: 0,
      time: 0,
      steps: [],
      active: [],
    };
    function add(title, duration, update, end, start) {
      s.steps.push({ title, duration, update, end, start });
    }
    // Scene Y is vertical. Each arm retains its own pose across the entire run.
    function travel(
      title,
      tool,
      target,
      ids = [],
      lanes = null,
      duration = 0.65,
      heights = {},
    ) {
      let start, laneStart, heightStart;
      add(
        title,
        duration,
        (q) => {
          const t = q * q * (3 - 2 * q);
          s.arms[tool] = start.map((v, i) =>
            target[i] == null ? v : v + (target[i] - v) * t,
          );
          if (tool === "flex" && target[1] != null) {
            s.nozzleZ = heightStart.map((z, i) =>
              target[1] === parkHeight || ids.includes(i + 1)
                ? z + ((heights[i] ?? target[1]) - z) * t
                : z,
            );
          }
          if (lanes)
            s.lanes = laneStart.map((v, i) => v + ((lanes[i] ?? v) - v) * t);
        },
        null,
        () => {
          start = s.arms[tool].slice();
          laneStart = s.lanes.slice();
          heightStart = s.nozzleZ.slice();
          s.tool = tool;
          s.active = ids;
        },
      );
    }
    function pipetteApproach(title, target, ids, lanes) {
      travel("移液器 · 全通道回安全高度", "flex", [null, parkHeight, null], ids);
      travel(
        title + " · XY 定位",
        "flex",
        [target[0], null, target[2]],
        ids,
        lanes,
        1.2,
      );
      travel(title + " · 到达孔口", "flex", [null, target[1], null], ids);
    }
    function jaw(title, open, end) {
      let origin;
      add(
        title,
        0.45,
        (q) => (s.jaw = origin + (open - origin) * q),
        end,
        () => (origin = s.jaw),
      );
    }
    function ramp(title, key, target, seconds) {
      let origin;
      add(
        title,
        seconds,
        (q) => (s[key] = origin + (target - origin) * q),
        null,
        () => (origin = s[key]),
      );
    }
    let plannedR = 0;
    const corridor = [420, null, 83];
    function orientGrip(targetR, prefix = "抓手") {
      if (Math.abs(plannedR - targetR) < 1e-4) return;
      travel(`${prefix} · 进入旋转走廊`, "grip", corridor, [], null, 0.75);
      let startR;
      const deg = targetR === 0 ? "180° 台面朝向" : "270° 堆栈朝向";
      add(
        `${prefix} · 旋转至 ${deg}`,
        0.55,
        (q) => {
          const t = q * q * (3 - 2 * q);
          s.gripR = startR + (targetR - startR) * t;
        },
        null,
        () => {
          startR = s.gripR;
          s.tool = "grip";
        },
      );
      plannedR = targetR;
    }
    function scanStack(loc, barcode = "P01-S5L1") {
      const target = locationSeat(loc, "reaction");
      const clearanceZ = target[2] + 185;
      const scanZ = target[2] + 112;
      const tag = formatLoc(loc);
      const sweepHalf = 26;
      orientGrip(-Math.PI / 2, "抓手扫码");
      travel(`抓手扫码 · 对准 ${tag}`, "grip", [target[0] - sweepHalf, null, clearanceZ], [], null, 0.85);
      travel(`抓手扫码 · 下降至扫码高度`, "grip", [null, target[1] + s.gripHeight + 2, null], [], null, 0.6);
      travel(`抓手扫码 · 贴近 ${tag}`, "grip", [null, null, scanZ], [], null, 0.45);
      let scanStartX;
      add(
        `抓手扫码 · 横向扫读 ${tag} 条码`,
        1.6,
        (q) => {
          const t = q * q * (3 - 2 * q);
          s.arms.grip[0] = scanStartX + sweepHalf * 2 * t;
        },
        () => {
          s.scanning = false;
          s.scannedBarcode = barcode;
        },
        () => {
          scanStartX = s.arms.grip[0];
          s.tool = "grip";
          s.scanning = true;
        },
      );
      travel(`抓手扫码 · 退出 ${tag}`, "grip", [null, null, clearanceZ], [], null, 0.45);
      travel(`抓手扫码 · 抬升回安全高度`, "grip", [null, gripParkHeight, null], [], null, 0.55);
    }
    // Supports deck-to-deck, stack-to-deck (出料), and deck-to-stack (回堆栈) per GripperService.
    function transfer(from, to, label = "抓手") {
      const fromStack = Boolean(parseStackLoc(from)),
        toStack = Boolean(parseStackLoc(to));
      const src = locationSeat(from, "reaction"),
        dst = locationSeat(to, "reaction");
      const srcLabel = formatLoc(from),
        dstLabel = formatLoc(to);
      jaw(`${label} · 张开夹指`, 1);
      orientGrip(fromStack ? -Math.PI / 2 : 0, label);
      if (fromStack) {
        const clearanceZ = src[2] + 185;
        travel(`${label} · 对准 ${srcLabel}`, "grip", [src[0], null, clearanceZ], [], null, 0.8);
        travel(`${label} · 下降至层位上方`, "grip", [null, src[1] + s.gripHeight + 5, null], [], null, 0.55);
        travel(`${label} · 伸入 ${srcLabel}`, "grip", [null, null, src[2]], [], null, 0.55);
        travel(`${label} · 下降至夹持面`, "grip", [null, src[1] + s.gripHeight, null], [], null, 0.32);
        jaw(`${label} · 夹紧反应板`, 0, () => {
          if (s.plate !== from) throw Error("移板条件不满足");
          s.plateSupportY = -Infinity;
          s.plate = "grip";
        });
        travel(`${label} · 抬离层板`, "grip", [null, src[1] + s.gripHeight + 5, null], [], null, 0.32);
        travel(`${label} · 拉出 ${srcLabel}`, "grip", [null, null, clearanceZ], [], null, 0.65);
        travel(`${label} · 持板抬升`, "grip", [null, gripParkHeight, null]);
      } else {
        travel(`${label} XY · ${srcLabel}`, "grip", [src[0], null, src[2]], [], null, 1.2);
        travel(`${label} Z · 下降至夹持面`, "grip", [null, src[1] + s.gripHeight, null]);
        jaw(`${label} G · 夹紧反应板`, 0, () => {
          if (
            s.plate !== from ||
            (from === stations.heat && s.rpm !== 0) ||
            (to === stations.pcr && s.lid !== 1)
          )
            throw Error("移板条件不满足");
          s.plateSupportY = -Infinity;
          s.plate = "grip";
        });
        travel(`${label} Z · 持板抬升`, "grip", [null, gripParkHeight, null]);
      }
      orientGrip(toStack ? -Math.PI / 2 : 0, label);
      if (toStack) {
        const clearanceZ = dst[2] + 185;
        travel(`${label} · 对准 ${dstLabel}`, "grip", [dst[0], null, clearanceZ], [], null, 0.9);
        travel(`${label} · 下降至层位上方`, "grip", [null, dst[1] + s.gripHeight + 5, null], [], null, 0.55);
        travel(`${label} · 送入 ${dstLabel}`, "grip", [null, null, dst[2]], [], null, 0.65);
        travel(`${label} · 放板到位`, "grip", [null, dst[1] + s.gripHeight, null], [], null, 0.32);
        add(`${label} · 耗材落座`, 0.1, null, () => (s.plateSupportY = dst[1]));
        jaw(`${label} · 松开反应板`, 1, () => (s.plate = to));
        travel(`${label} · 空爪抬离`, "grip", [null, dst[1] + s.gripHeight + 5, null], [], null, 0.32);
        travel(`${label} · 退出 ${dstLabel}`, "grip", [null, null, clearanceZ], [], null, 0.55);
        travel(`${label} · 空爪抬升`, "grip", [null, gripParkHeight, null]);
      } else {
        travel(`${label} XY · 搬运至 ${dstLabel}`, "grip", [dst[0], null, dst[2]], [], null, 1.2);
        travel(`${label} Z · 放板到位`, "grip", [null, dst[1] + s.gripHeight, null]);
        add("放板 · 耗材落座", 0.1, null, () => (s.plateSupportY = dst[1]));
        travel(`${label} Z · 下压 2 mm`, "grip", [null, dst[1] + s.gripHeight - 2, null], [], null, 0.32);
        jaw(`${label} G · 松开反应板`, 1, () => (s.plate = to));
        travel(`${label} Z · 空爪抬升`, "grip", [null, gripParkHeight, null]);
      }
    }
    ramp("温控模块 · 源板预冷", "temp", 12, 3);
    scanStack(stations.stackPlate, "P01-S5L1");
    transfer(stations.stackPlate, stations.reaction, "出料");
    travel("抓手 · 进入避让位", "grip", [656, null, 83], [], null, 0.9);
    const enabled = channels.filter((c) => c.enabled);
    for (const [kind, location, type, key] of [
      ["取头", stations.tips, "tips", "tipWell"],
      ["吸液", stations.source, "source", "sourceWell"],
      ["排液", stations.reaction, "reaction", "destWell"],
    ]) {
      const groups = new Map();
      for (const c of enabled) {
        const col = c[key].slice(1);
        if (!groups.has(col)) groups.set(col, []);
        groups.get(col).push(c);
      }
      const batches = [];
      for (const group of groups.values()) {
        const duplicates =
          new Set(group.map((c) => c[key])).size !== group.length;
        if (duplicates) batches.push(...group.map((c) => [c]));
        else batches.push(group);
      }
      for (const group of batches) {
        const ids = group.map((c) => c.id),
          col = group[0][key].slice(1);
        const target = well(location, type, "A" + col),
          lanes = {};
        for (const c of group)
          lanes[c.id - 1] = well(location, type, c[key])[2] - target[2];
        // Flexible8 driver fills idle Y axes from the previous channel in 9 mm increments.
        const first = ids[0] - 1;
        let previousY = lanes[first] - (first + 1) * 9;
        for (let i = 0; i < 8; i++) {
          lanes[i] ??= previousY + 9;
          if (i > 0 && Math.round((lanes[i] - previousY) * 100) / 100 < 8.95)
            throw Error(
              `${kind}第 ${col} 列：CH${i}、CH${i + 1} 的 Y 顺序或间距不可达`,
            );
          previousY = lanes[i];
        }
        const overlap = defs.tips.parameters.tipOverlap,
          exposed = defs.tips.parameters.tipLength - overlap;
        // Pose is the nozzle end. Mounted tips extend below it.
        const nozzleTop = target[1] + (kind === "取头" ? 2 : exposed + 2);
        pipetteApproach(
          `${kind} · ${location} / 第 ${col} 列`,
          [target[0], nozzleTop, target[2]],
          ids,
          lanes,
        );
        const heights={};
        if(kind!=='取头') for(const c of group){
          const w=defs.reaction.wells[c[key]];
          heights[c.id-1]=well(location,type,c[key])[1]-w.depth+exposed+c.bottomClearance;
        }
        travel(
          kind === "取头" ? "取头 · 压入吸头" : "移液 · 进入孔内",
          "flex",
          [
            null,
            kind === "取头"
              ? target[1] - overlap
              : target[1] +
                exposed -
                defs.reaction.wells[group[0][key]].depth +
                2,
            null,
          ],
          ids,null,0.65,heights,
        );
        add(`${kind} · CH ${ids.join(" / ")}`, 0.65, null, () => {
          for (const c of group) {
            if (kind === "取头") {
              c.tip = true;
              s.removed.push(c.tipWell);
            } else if (kind === "吸液") {
              c.liquid += c.volume;
              source.set(c.sourceWell, source.get(c.sourceWell) - c.volume);
            } else {
              c.liquid -= c.volume;
              destination.set(
                c.destWell,
                destination.get(c.destWell) + c.volume,
              );
            }
          }
          for (const c of channels) {
            c.src = source.get(c.sourceWell);
            c.dst = destination.get(c.destWell);
          }
        });
        travel(
          kind === "取头" ? "取头 · 全通道回安全高度" : "移液 · 退至孔口",
          "flex",
          [null, kind === "取头" ? parkHeight : nozzleTop, null],
          ids,
        );
      }
    }
    const waste = center(stations.trash),
      selected = enabled.map((c) => c.id);
    const wasteLanes = channels.map((_, index) => index * 9);
    pipetteApproach("弃头", [waste[0], 198, waste[2] - 31.5], selected, wasteLanes);
    add("弃头 · 推离吸头", 0.35, null, () => {
      for (const c of enabled) {
        const index = c.id - 1;
        if (!c.tip) continue;
        c.tip = false;
        s.discardedTips.push({index, x:s.arms.flex[0], z:s.arms.flex[2]+s.lanes[index], height:s.nozzleZ[index], progress:0});
      }
    });
    add("弃头 · 落入废弃仓", 0.78, progress => {
      for (const tip of s.discardedTips) tip.progress = progress;
    });
    travel("移液器 · 全通道抬升", "flex", [null, parkHeight, null], selected);
    travel("移液器 · 进入避让位", "flex", [-25, null, 20], [], null, 1.2);
    // Run heater-shaker, PCR thermal cycling, and return P01 back to the stacker.
    transfer(stations.reaction, stations.heat);
    ramp("加热振荡 · 升温", "heat", 32, 3);
    ramp("加热振荡 · 启动", "rpm", 450, 1);
    add("加热振荡 · 保持", 2);
    ramp("加热振荡 · 停振", "rpm", 0, 1);
    transfer(stations.heat, stations.pcr);
    ramp("PCR · 关盖", "lid", 0, 1.2);
    for (let n = 1; n <= 2; n++) {
      add(`PCR · 循环 ${n}/2`, 0.3, null, () => (s.cycle = n));
      ramp(`PCR · 阶段 A / ${n}`, "pcr", 48, 2);
      ramp(`PCR · 阶段 B / ${n}`, "pcr", 35, 2);
    }
    ramp("PCR · 开盖", "lid", 1, 1.2);
    transfer(stations.pcr, stations.stackPlate, "回堆栈");
    orientGrip(0, "回堆栈");
    travel("抓手 · 返回停靠位", "grip", [656, gripParkHeight, 83], [], null, 0.9);
    return s;
  }
  function advance(s, dt) {
    while (dt > 1e-8 && s.index < s.steps.length) {
      const a = s.steps[s.index];
      if (!s.time) a.start?.();
      const used = Math.min(dt, a.duration - s.time);
      s.time += used;
      s.elapsed += used;
      dt -= used;
      a.update?.(s.time >= a.duration - 1e-8 ? 1 : s.time / a.duration);
      if (s.time >= a.duration - 1e-8) {
        a.end?.();
        s.index++;
        s.time = 0;
      }
    }
  }
  return { gantryLift, parkHeight, gripParkHeight, stations, labels, baseKey, isStack, parseStackLoc, formatLoc, stackCenter, stackLayerSeat, locationSeat, center, seat, well, make, advance };
})();
