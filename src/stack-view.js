function renderSlotStack(legend, slot, state, model) {
  const labwareLoadForKey = {
    tips: 'mgi_prepall_96_filtertiprack_300ul_sterile',
    source: 'biorad_96_wellplate_200ul_pcr',
    reaction: 'biorad_96_wellplate_200ul_pcr',
    high: 'mgi_prepall_plate_carrier_high_adapter',
    low: 'mgi_prepall_plate_carrier_low_adapter',
  };
  let entries;
  if (model.isStack(slot)) {
    const bay = DEVICE.stacks[slot];
    const spec = DEVICE.stackTypes[bay.type];
    const dynPlate = model.parseStackLoc(state.plate);
    entries = Array.from({ length: spec.layers }, (_, i) => {
      const layer = i + 1;
      const isDyn = dynPlate && dynPlate.bay === slot && dynPlate.layer === layer;
      const item = bay.labwares?.[String(layer)];
      const name = isDyn
        ? `${model.labels.reaction}${state.scannedBarcode ? ` · ${state.scannedBarcode}` : ""}`
        : item
          ? item.label
          : "空层位";
      return { tag: `L${layer}`, name, loadName: isDyn ? labwareLoadForKey.reaction : null };
    }).reverse();
    entries.push({ tag: bay.type.toUpperCase(), name: model.labels[bay.type], loadName: null });
  } else {
    const baseKey = model.baseKey(slot);
    const layers = [{ name: model.labels[baseKey], loadName: labwareLoadForKey[baseKey] || null }];
    if (slot === model.stations.source) layers.push({ name: model.labels.source, loadName: labwareLoadForKey.source });
    if (slot === model.stations.deep) {
      layers.push(
        { name: model.labels.deepAdapter, loadName: 'mgi_prepall_deepwell_plate_adapter_d' },
        { name: model.labels.deepPlate, loadName: 'mgi_96_wellplate_1.3ml_deep' },
      );
    }
    if (slot === model.stations.tips) {
      layers.push({ name: `${model.labels.tips} · ${96 - state.removed.length}/96`, loadName: labwareLoadForKey.tips });
    }
    if (slot === state.plate) layers.push({ name: model.labels.reaction, loadName: labwareLoadForKey.reaction });
    entries = layers.map((l, i) => ({ tag: `L${i + 1}`, name: l.name, loadName: l.loadName })).reverse();
  }
  const key = JSON.stringify(entries);
  if (legend.dataset.layers === key) return;
  legend.dataset.layers = key;
  legend.replaceChildren(...entries.map(({ tag, name, loadName }) => {
    const li = document.createElement('li');
    const level = document.createElement('small');
    level.textContent = tag;
    const span = document.createElement('span');
    span.textContent = name;
    li.append(level, span);
    if (loadName) {
      const link = document.createElement('a');
      link.className = 'stack-detail-link';
      link.href = `#labware/${loadName}`;
      link.textContent = '详情 ↗';
      link.title = '在耗材库查看 3D 模型与参数';
      li.append(link);
    }
    return li;
  }));
}
