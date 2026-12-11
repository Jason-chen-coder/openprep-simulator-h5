const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const ctx = vm.runInNewContext(
  [
    "data/labware-catalog.js",
    "src/labware-detail-data.js",
    "src/labware-3d.js",
  ]
    .map((p) => readFileSync(p, "utf8"))
    .join("\n") +
    "\n({ LABWARE_CATALOG, LabwareDetailModel, Labware3D })",
);

const { LABWARE_CATALOG, LabwareDetailModel, Labware3D } = ctx;

assert.equal(LABWARE_CATALOG.items.length, 67, "expected 67 OpenPrep non-trash consumables");
assert.equal(Object.keys(LABWARE_CATALOG.byLoadName).length, 67);

const VALID_ARCHETYPES = new Set([
  "tipRack",
  "plateCarrier",
  "pcrHardShell",
  "pcrSemiSkirt",
  "clearMicroplate",
  "deepWellPlate",
  "multiReservoir",
  "singleReservoir",
  "singleTube",
  "aluminumBlock",
  "specializedAdapter",
]);

const DETAIL_DIAGRAMS = [
  "board_area.png",
  "board_elevation_height.png",
  "bottom_shape_flat.png",
  "bottom_shape_u.png",
  "bottom_shape_v.png",
  "circular_offset.png",
  "circular_well_spacing.png",
  "rectangular_offset.png",
  "rectangular_well_spacing.png",
  "reservoir_bottom_shape_flat.png",
  "reservoir_bottom_shape_round.png",
  "reservoir_bottom_shape_vbottom.png",
  "reservoir_offset.png",
  "shape_side_circular.png",
  "shape_side_rectangular.png",
  "tip_height.png",
  "tubeRack_height.png",
  "well_plate_bottom_shape_flat.png",
  "well_plate_bottom_shape_round.png",
  "well_plate_bottom_shape_vbottom.png",
];

for (const img of DETAIL_DIAGRAMS) {
  assert.ok(existsSync(path.join("assets/labware/detail", img)), `missing detail diagram ${img}`);
}

for (const def of LABWARE_CATALOG.items) {
  const ln = def.parameters.loadName;
  assert.ok(def.dimensions.xDimension > 0, `${ln} xDimension`);
  assert.ok(def.dimensions.yDimension > 0, `${ln} yDimension`);
  assert.ok(def.dimensions.zDimension > 0, `${ln} zDimension`);
  assert.notEqual(def.metadata.displayCategory, "trash", `${ln} should exclude trash`);

  for (const imgPath of def.images) {
    assert.ok(existsSync(imgPath), `missing image on disk: ${imgPath}`);
  }

  const detail = LabwareDetailModel.parseLabwareDetail(def);
  assert.ok(detail.displayName.length > 0, `${ln} displayName`);
  const svg = LabwareDetailModel.buildLabwareSchematicSVG(detail);
  assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"), `${ln} schematic svg`);

  const profile = Labware3D.resolveProfile(def);
  assert.ok(VALID_ARCHETYPES.has(profile.archetype), `${ln} unknown archetype ${profile.archetype}`);
}

// Verify multi-region parsing matching alab-studio LabwareDetailData
const adapter36 = LabwareDetailModel.parseLabwareDetail(LABWARE_CATALOG.byLoadName.openprep_36_well_24_4_8_adapter);
assert.equal(adapter36.fields.length, 3);
assert.equal(adapter36.wellCount, 36);

const block26 = LabwareDetailModel.parseLabwareDetail(LABWARE_CATALOG.byLoadName["mdk_26_aluminumBlock_24x1.5ml_2x50ml"]);
assert.equal(block26.fields.length, 2);
assert.equal(block26.wellCount, 26);

const block56 = LabwareDetailModel.parseLabwareDetail(LABWARE_CATALOG.byLoadName["mdk_56_aluminumblock_24x1.5ml_32x200ul"]);
assert.equal(block56.fields.length, 2);
assert.equal(block56.wellCount, 56);

const block84 = LabwareDetailModel.parseLabwareDetail(LABWARE_CATALOG.byLoadName["mdk_84_aluminumBlock_12x1.5ml_72x200ul"]);
assert.equal(block84.fields.length, 2);
assert.equal(block84.wellCount, 84);

// Verify string-number normalization
const adapter5 = LabwareDetailModel.parseLabwareDetail(LABWARE_CATALOG.byLoadName.openprep_5_well_reservoir_adapter_c);
assert.equal(adapter5.fields[0].depth, 31.18);

// Verify Bio-Rad 96 & 300ul tip rack core simulator items
const bioRad96 = LabwareDetailModel.parseLabwareDetail(LABWARE_CATALOG.byLoadName.biorad_96_wellplate_200ul_pcr);
assert.equal(bioRad96.wellCount, 96);
assert.equal(bioRad96.maximumVolume, 200);
assert.deepEqual([...bioRad96.bottomShapes], ["v"]);
assert.equal(bioRad96.isGripperCompatible, true);

const tip300 = LabwareDetailModel.parseLabwareDetail(LABWARE_CATALOG.byLoadName.openprep_96_filtertiprack_300ul_sterile);
assert.equal(tip300.wellCount, 96);
assert.equal(tip300.fields[0].isTiprack, true);
assert.equal(tip300.fields[0].tipLength, 54);

console.log("PASS 67 OpenPrep consumables metadata, assets, detail parser, 2D SVG, and 3D profiles");
