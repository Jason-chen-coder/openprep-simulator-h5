#!/usr/bin/env python3
"""Sync OpenPrep labware definitions, product photos, and detail diagrams from alab-studio."""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
TARGET_IMG_ROOT = REPO_ROOT / "assets" / "labware" / "images"
TARGET_DETAIL_DIR = REPO_ROOT / "assets" / "labware" / "detail"
TARGET_CATALOG_PATH = REPO_ROOT / "data" / "labware-catalog.js"
SAFE_LOAD_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]+$")

ALPHATOOL_SHARED_OPENPREP = [
    "corning_96_wellplate_200ul_pcr",
    "gsbio_96_wellplate_100ul",
    "gsbio_96_wellplate_200ul",
    "mdk_24_aluminumblock_5ml",
    "mdk_24_aluminumBlock_24x1.5ml_screwcap",
    "mdk_24_aluminumBlock_24x2ml_snapcap",
    "mdk_24_well_aluminumBlock_24x1.5ml_screwcap",
    "mdk_26_aluminumBlock_24x1.5ml_2x50ml",
    "mdk_56_aluminumblock_24x1.5ml_32x200ul",
    "mdk_84_aluminumBlock_12x1.5ml_72x200ul",
    "mdk_pcrplate_plateadapter_general",
    "openprep_8_reservoir_22ml",
    "openprep_12_reservoir_15ml",
    "openprep_12_reservoir_22ml",
    "openprep_96_wellplate_2.2ml_deep",
]

IMAGE_EXTS = (".png", ".jpg", ".jpeg")


def to_number(value, default=None):
    if isinstance(value, bool):
        return default
    if isinstance(value, (int, float)):
        return value if math.isfinite(value) else default
    if isinstance(value, str):
        s = value.strip()
        if not s:
            return default
        try:
            n = float(s)
            if not math.isfinite(n):
                return default
            if n.is_integer() and "." not in s:
                return int(n)
            return n
        except ValueError:
            return default
    return default


def normalize_coords(obj):
    if not isinstance(obj, dict):
        return None
    out = {}
    for axis in ("x", "y", "z"):
        if axis in obj:
            n = to_number(obj[axis])
            if n is not None:
                out[axis] = n
    return out


def normalize_stacking_map(raw):
    if not isinstance(raw, dict):
        return {}
    out = {}
    for key, val in raw.items():
        if val is None:
            out[key] = None
        elif isinstance(val, dict):
            out[key] = normalize_coords(val)
    return out


def normalize_well(raw):
    if not isinstance(raw, dict):
        return None
    out = dict(raw)
    for k in ("x", "y", "z", "depth", "diameter", "xDimension", "yDimension", "totalLiquidVolume"):
        if k in out and out[k] is not None:
            n = to_number(out[k])
            if n is not None:
                out[k] = n
    if isinstance(out.get("shape"), str):
        out["shape"] = out["shape"].strip().lower()
    return out


def extract_localized_names(raw_name):
    """Parse JSON-encoded {'zh':..., 'en':...} strings or plain display names."""
    if isinstance(raw_name, dict):
        zh = str(raw_name.get("zh") or raw_name.get("zh_CN") or raw_name.get("en") or "").strip()
        en = str(raw_name.get("en") or raw_name.get("zh") or "").strip()
        return zh, en
    if isinstance(raw_name, str):
        s = raw_name.strip()
        if s.startswith("{"):
            try:
                parsed = json.loads(s)
                if isinstance(parsed, dict):
                    zh = str(parsed.get("zh") or parsed.get("zh_CN") or parsed.get("en") or "").strip()
                    en = str(parsed.get("en") or parsed.get("zh") or "").strip()
                    return zh, en
            except json.JSONDecodeError:
                pass
        return s, s
    return "", ""


def normalize_definition(raw_def):
    d = json.loads(json.dumps(raw_def))

    # Normalize dimensions
    dims = d.get("dimensions") or {}
    for k in ("xDimension", "yDimension", "zDimension"):
        if k in dims:
            n = to_number(dims[k], 0)
            dims[k] = n
    d["dimensions"] = dims

    # Normalize parameters
    params = d.get("parameters") or {}
    for k in ("tipLength", "tipOverlap", "gripOffsetFromLabwareBottom", "magneticModuleEngageHeight"):
        if k in params and params[k] is not None:
            n = to_number(params[k])
            if n is not None:
                params[k] = n
    if isinstance(params.get("gripOffset"), dict):
        params["gripOffset"] = normalize_coords(params["gripOffset"])
    d["parameters"] = params

    # Normalize wells
    wells = {}
    for well_name, well_val in (d.get("wells") or {}).items():
        nw = normalize_well(well_val)
        if nw is not None:
            wells[well_name] = nw
    d["wells"] = wells

    # Normalize fieldWrappers
    if isinstance(d.get("fieldWrappers"), list):
        wrappers = []
        for w in d["fieldWrappers"]:
            if not isinstance(w, dict):
                continue
            wc = dict(w)
            if isinstance(wc.get("wells"), dict):
                nw_map = {}
                for wk, wv in wc["wells"].items():
                    nw = normalize_well(wv)
                    if nw is not None:
                        nw_map[wk] = nw
                wc["wells"] = nw_map
            if isinstance(wc.get("offset"), dict):
                wc["offset"] = {
                    k: to_number(v, 0) for k, v in wc["offset"].items() if to_number(v) is not None
                }
            if isinstance(wc.get("spacing"), dict):
                wc["spacing"] = {
                    k: to_number(v) for k, v in wc["spacing"].items() if to_number(v) is not None
                }
            if isinstance(wc.get("parameters"), dict):
                wp = dict(wc["parameters"])
                if "tipLength" in wp and wp["tipLength"] is not None:
                    wp["tipLength"] = to_number(wp["tipLength"], wp["tipLength"])
                wc["parameters"] = wp
            wrappers.append(wc)
        d["fieldWrappers"] = wrappers

    # Normalize stacking offsets
    if isinstance(d.get("defaultStackingOffset"), dict):
        d["defaultStackingOffset"] = normalize_coords(d["defaultStackingOffset"])
    if "stackingOffsetWithLabware" in d:
        d["stackingOffsetWithLabware"] = normalize_stacking_map(d.get("stackingOffsetWithLabware"))
    if "stackingOffsetWithModule" in d:
        d["stackingOffsetWithModule"] = normalize_stacking_map(d.get("stackingOffsetWithModule"))

    # Normalize display names (check metadata.displayName and fallback to groups[0] if needed)
    meta = d.get("metadata") or {}
    zh, en = extract_localized_names(meta.get("displayName"))
    if not zh:
        zh = params.get("loadName", "")
    if not en:
        en = zh
    d["displayNameZh"] = zh
    d["displayNameEn"] = en
    d["metadata"] = meta
    return d


def merge_stacking(old_def, new_def):
    merged = json.loads(json.dumps(new_def))
    old_lw = old_def.get("stackingOffsetWithLabware") or {}
    new_lw = new_def.get("stackingOffsetWithLabware") or {}
    if old_lw or new_lw:
        merged["stackingOffsetWithLabware"] = {**old_lw, **new_lw}
    old_mod = old_def.get("stackingOffsetWithModule") or {}
    new_mod = new_def.get("stackingOffsetWithModule") or {}
    if old_mod or new_mod:
        merged["stackingOffsetWithModule"] = {**old_mod, **new_mod}
    return merged


def get_image_dimensions(path: Path) -> tuple[int, int]:
    out = subprocess.check_output(
        ["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
        text=True,
    )
    w = h = 0
    for line in out.splitlines():
        if "pixelWidth:" in line:
            w = int(line.split(":")[-1].strip())
        elif "pixelHeight:" in line:
            h = int(line.split(":")[-1].strip())
    return w, h


def copy_and_optimize_image(src: Path, dst: Path):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    try:
        w, h = get_image_dimensions(dst)
        if max(w, h) > 720:
            subprocess.run(
                ["sips", "-Z", "720", str(dst)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    except Exception as exc:
        print(f"Warning: could not resize {dst}: {exc}")

    # Convert to compact WebP (supports full alpha + lossy compression) when cwebp is available,
    # while keeping smaller JPG/PNG or falling back if conversion fails.
    webp_tool = shutil.which("cwebp")
    if webp_tool:
        webp_dst = dst.with_suffix(".webp")
        try:
            subprocess.run(
                [webp_tool, "-quiet", "-q", "82", "-m", "4", str(dst), "-o", str(webp_dst)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            if webp_dst.is_file() and webp_dst.stat().st_size < dst.stat().st_size:
                dst.unlink()
                return webp_dst
            if webp_dst.is_file():
                webp_dst.unlink()
        except Exception:
            if webp_dst.is_file():
                webp_dst.unlink()
    return dst


def collect_source_images(source_root: Path, load_name: str) -> list[Path]:
    # Follow alab-studio localLabwareImages() ordering: alphatool, openprep, pathology
    # Prefer openprep images if present; otherwise fall back to alphatool.
    for product in ("openprep", "alphatool", "pathology"):
        img_dir = source_root / "assets" / product / "labware" / "images" / load_name
        if img_dir.is_dir():
            files = sorted(
                p for p in img_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS
            )
            if files:
                return files
    return []


def resolve_source_root(cli_root: str | None) -> Path:
    if cli_root:
        return Path(cli_root).expanduser().resolve()
    env_root = os.environ.get("ALAB_STUDIO_ROOT")
    if env_root:
        return Path(env_root).expanduser().resolve()
    # Try sibling checkout next to this workspace before failing
    sibling = REPO_ROOT.parent.parent / "alab-studio"
    if sibling.is_dir():
        return sibling.resolve()
    raise SystemExit(
        "alab-studio source root not found. Pass --source-root <path> or set ALAB_STUDIO_ROOT."
    )


def main():
    parser = argparse.ArgumentParser(
        description="Sync OpenPrep labware definitions, product photos, and detail diagrams from alab-studio."
    )
    parser.add_argument(
        "--source-root",
        help="Path to the alab-studio repository root (defaults to ALAB_STUDIO_ROOT env var).",
    )
    args = parser.parse_args()
    source_root = resolve_source_root(args.source_root)
    if not source_root.is_dir():
        raise SystemExit(f"Source directory not found: {source_root}")

    openprep_def_dir = source_root / "assets" / "openprep" / "labware" / "definitions" / "1"
    alphatool_def_dir = source_root / "assets" / "alphatool" / "labware" / "definitions" / "2"
    detail_img_dir = source_root / "assets" / "images" / "labware_detail"

    for req_dir in (openprep_def_dir, alphatool_def_dir, detail_img_dir):
        if not req_dir.is_dir():
            raise SystemExit(f"Required source directory not found: {req_dir}")

    # Phase 1: Validate and parse all inputs before modifying any tracked target assets
    stacking_display_names: dict[str, dict[str, str]] = {}
    for rel_dir in (
        "assets/alphatool/labware/definitions/2",
        "assets/pathology/labware/definitions/1",
        "assets/openprep/labware/definitions/1",
    ):
        dpath = source_root / rel_dir
        if not dpath.is_dir():
            continue
        for fp in sorted(dpath.glob("*.json")):
            raw = json.loads(fp.read_text(encoding="utf-8"))
            norm = normalize_definition(raw)
            ln = norm["parameters"]["loadName"]
            stacking_display_names[ln] = {
                "zh": norm["displayNameZh"],
                "en": norm["displayNameEn"],
            }

    # Build OpenPrep catalog in same load order as LabwareModel:
    # first alphaTool shared files, then openprep local files (with stacking merge).
    catalog_by_load: dict[str, dict] = {}
    for ln in ALPHATOOL_SHARED_OPENPREP:
        fp = alphatool_def_dir / f"{ln}.json"
        if not fp.is_file():
            raise FileNotFoundError(f"Missing shared alphaTool definition: {fp}")
        norm = normalize_definition(json.loads(fp.read_text(encoding="utf-8")))
        norm["sourceOrigin"] = "alphatool"
        catalog_by_load[ln] = norm

    for fp in sorted(openprep_def_dir.glob("*.json")):
        raw = json.loads(fp.read_text(encoding="utf-8"))
        if raw.get("metadata", {}).get("displayCategory") == "trash":
            continue
        norm = normalize_definition(raw)
        ln = norm["parameters"]["loadName"]
        if not SAFE_LOAD_NAME_RE.match(ln) or ln in (".", ".."):
            raise ValueError(f"Unsafe labware loadName: {ln!r}")
        norm["sourceOrigin"] = "openprep"
        if ln in catalog_by_load:
            norm = merge_stacking(catalog_by_load[ln], norm)
            norm["sourceOrigin"] = "openprep"
        catalog_by_load[ln] = norm

    # Phase 2: Stage all images and detail diagrams into a temporary directory first
    stage_parent = TARGET_IMG_ROOT.parent
    stage_parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".sync-stage-", dir=stage_parent) as tmp_dir:
        tmp_root = Path(tmp_dir)
        stage_imgs = tmp_root / "images"
        stage_detail = tmp_root / "detail"
        stage_imgs.mkdir(parents=True, exist_ok=True)
        stage_detail.mkdir(parents=True, exist_ok=True)

        detail_count = 0
        for p in sorted(detail_img_dir.iterdir()):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                shutil.copy2(p, stage_detail / p.name)
                detail_count += 1

        items = []
        img_total = 0
        for ln in sorted(catalog_by_load.keys()):
            d = catalog_by_load[ln]
            src_imgs = collect_source_images(source_root, ln)
            rel_imgs = []
            for src in src_imgs:
                dst = stage_imgs / ln / src.name
                final_dst = copy_and_optimize_image(src, dst)
                rel_imgs.append(f"assets/labware/images/{ln}/{final_dst.name}")
                img_total += 1
            d["images"] = rel_imgs
            items.append(d)

        payload = {
            "items": items,
            "byLoadName": {d["parameters"]["loadName"]: d for d in items},
            "stackingDisplayNames": stacking_display_names,
        }
        js = "const LABWARE_CATALOG = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"

        # Phase 3: Swap staged outputs into place only after full validation & staging succeed
        if TARGET_IMG_ROOT.exists():
            shutil.rmtree(TARGET_IMG_ROOT)
        if TARGET_DETAIL_DIR.exists():
            shutil.rmtree(TARGET_DETAIL_DIR)
        shutil.move(str(stage_imgs), str(TARGET_IMG_ROOT))
        shutil.move(str(stage_detail), str(TARGET_DETAIL_DIR))
        TARGET_CATALOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        TARGET_CATALOG_PATH.write_text(js, encoding="utf-8")

    img_bytes = sum(p.stat().st_size for p in (REPO_ROOT / "assets" / "labware").rglob("*") if p.is_file())
    print(f"Synced {len(items)} OpenPrep consumables, {img_total} product images, {detail_count} detail diagrams.")
    print(f"Catalog size: {TARGET_CATALOG_PATH.stat().st_size / 1024:.1f} KB")
    print(f"Total assets/labware size: {img_bytes / (1024 * 1024):.2f} MB")


if __name__ == "__main__":
    main()
