function renderSlotStack(legend, slot, state, model) {
  const layers = [model.labels[model.baseKey(slot)]];
  if (slot === model.stations.source) layers.push(model.labels.source);
  if (slot === model.stations.tips) layers.push(`${model.labels.tips} · ${96 - state.removed.length}/96`);
  if (slot === state.plate) layers.push(model.labels.reaction);
  const key = JSON.stringify(layers);
  if (legend.dataset.layers === key) return;
  legend.dataset.layers = key;
  legend.replaceChildren(...layers.map((name, i) => {
    const li = document.createElement('li');
    const level = document.createElement('small');
    level.textContent = `L${i + 1}`;
    li.append(level, name);
    return li;
  }).reverse());
}
