"""
Extrai prédios e árvores da nuvem LiDAR classificada do MDS 2020 do GeoSampa.

Entrada: quadrículas MDS_*.laz (ou .zip com elas), LAS 1.4, SIRGAS 2000 / UTM 23S (EPSG:31983),
~15 pts/m², classes ASPRS: 2 solo, 3/4/5 vegetação baixa/média/alta, 6 edificação; RGB em cada ponto.
Saída: JSON com coordenadas lat/lon (WGS84), lido por tools/venue-build/build-context.ts:
  - buildings: contorno (do raster de pontos de edificação a 1 m), altura do telhado acima do solo
    (percentil 75 dentro do contorno), cota do solo e cor média dos pontos do telhado;
  - trees: copas = máximos locais da altura da vegetação acima do solo; raio = área da copa
    atribuída a cada máximo; altura e cor média.

Licença dos dados: CC BY-SA, "© Produzido por SMUL-PMSP-PRODAM - CC-BY-SA". O download do GeoSampa
exige CAPTCHA e é manual: esta ferramenta só lê arquivos locais e nunca acessa a rede.

Uso:
  python -I tools/venue-build/lidar/mds_extract.py --venue venues/morumbi/venue.json \
      --out venues/morumbi/sources/lidar-surface.json  venues/morumbi/sources/geosampa/mds/*.zip
  python -I tools/venue-build/lidar/mds_extract.py --selftest
"""
from __future__ import annotations

import argparse
import io
import json
import math
import sys
import zipfile
from datetime import date
from pathlib import Path

import laspy
import numpy as np
from pyproj import Transformer
from scipy import ndimage
import shapely

SRC_EPSG = 31983
GROUND, VEG_LOW, VEG_MED, VEG_HIGH, BUILDING = 2, 3, 4, 5, 6


class Raster:
    """Acumuladores por célula numa grade UTM alinhada aos eixos, centrada no estádio."""

    def __init__(self, e0: float, n0: float, half: float, res: float):
        self.res = res
        self.n = int(round(2 * half / res))
        self.x0, self.y0 = e0 - half, n0 - half  # canto sudoeste
        size = self.n * self.n
        self.g_sum = np.zeros(size)
        self.g_cnt = np.zeros(size, np.int64)
        self.b_max = np.full(size, -np.inf)
        self.b_cnt = np.zeros(size, np.int64)
        self.b_rgb = np.zeros((size, 3))
        self.v_max = np.full(size, -np.inf)
        self.v_rgb = np.zeros((size, 3))
        self.v_cnt = np.zeros(size, np.int64)

    def cells(self, x, y):
        ix = np.floor((x - self.x0) / self.res).astype(np.int64)
        iy = np.floor((y - self.y0) / self.res).astype(np.int64)
        ok = (ix >= 0) & (ix < self.n) & (iy >= 0) & (iy < self.n)
        return iy * self.n + ix, ok

    def add(self, x, y, z, cls, rgb):
        flat, ok = self.cells(x, y)
        flat, z, cls, rgb = flat[ok], z[ok], cls[ok], rgb[ok]
        m = cls == GROUND
        self.g_sum += np.bincount(flat[m], weights=z[m], minlength=self.g_sum.size)
        self.g_cnt += np.bincount(flat[m], minlength=self.g_cnt.size)
        m = cls == BUILDING
        np.maximum.at(self.b_max, flat[m], z[m])
        self.b_cnt += np.bincount(flat[m], minlength=self.b_cnt.size)
        for k in range(3):
            self.b_rgb[:, k] += np.bincount(flat[m], weights=rgb[m, k], minlength=self.b_cnt.size)
        m = (cls == VEG_MED) | (cls == VEG_HIGH)
        np.maximum.at(self.v_max, flat[m], z[m])
        self.v_cnt += np.bincount(flat[m], minlength=self.v_cnt.size)
        for k in range(3):
            self.v_rgb[:, k] += np.bincount(flat[m], weights=rgb[m, k], minlength=self.v_cnt.size)
        return int(ok.sum())

    def grid(self, a):
        return a.reshape(self.n, self.n)  # [iy][ix], iy cresce para o norte


def iter_las(paths: list[Path]):
    for p in paths:
        if p.suffix.lower() == ".zip":
            with zipfile.ZipFile(p) as zf:
                for name in zf.namelist():
                    if name.lower().endswith((".laz", ".las")) and not name.startswith(("/", "..")):
                        yield name, laspy.read(io.BytesIO(zf.read(name)))
        else:
            yield p.name, laspy.read(p)


def rgb8(las) -> np.ndarray:
    names = set(las.point_format.dimension_names)
    if not {"red", "green", "blue"} <= names:
        return np.full((len(las.x), 3), 128.0)
    rgb = np.column_stack([np.asarray(las.red), np.asarray(las.green), np.asarray(las.blue)]).astype(float)
    return rgb / 257.0 if rgb.max() > 255 else rgb  # LAS guarda 16 bits


def ground_model(r: Raster) -> np.ndarray:
    """Solo médio por célula; lacunas (sob prédios) recebem o valor do solo medido mais próximo, suavizado."""
    g = np.where(r.g_cnt > 0, r.g_sum / np.maximum(r.g_cnt, 1), np.nan)
    g = r.grid(g)
    nan = np.isnan(g)
    if nan.all():
        raise SystemExit("nenhum ponto de solo (classe 2) na área")
    idx = ndimage.distance_transform_edt(nan, return_distances=False, return_indices=True)
    filled = g[tuple(idx)]
    smooth = ndimage.uniform_filter(filled, size=5)
    return np.where(nan, smooth, g)


def hexcolor(rgb) -> str:
    r, g, b = (int(max(0, min(255, round(v)))) for v in rgb)
    return f"#{r:02x}{g:02x}{b:02x}"


def extract_buildings(r: Raster, ground: np.ndarray, min_area: float, simplify: float):
    cnt = r.grid(r.b_cnt)
    top = r.grid(r.b_max)
    h = np.where(cnt > 0, top - ground, 0.0)
    mask = (cnt > 0) & (h > 2.0)
    mask = ndimage.binary_fill_holes(mask)
    mask = ndimage.binary_opening(mask, iterations=1)
    # separa edificações coladas onde a altura salta (> 2,5 m entre células vizinhas): torre ao lado de
    # casa vira duas peças; telhado inclinado (variação gradual) continua inteiro
    hs_ = ndimage.median_filter(np.where(mask, h, 0.0), size=3)
    jump = np.zeros_like(mask)
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        d = np.abs(hs_ - np.roll(np.roll(hs_, dy, 0), dx, 1)) > 2.5
        jump |= d & mask & np.roll(np.roll(mask, dy, 0), dx, 1)
    core = mask & ~jump
    lab, nlab = ndimage.label(core)
    # células de borda (salto) voltam para o rótulo mais próximo
    if nlab:
        _, idx = ndimage.distance_transform_edt(lab == 0, return_indices=True)
        lab = np.where(mask, lab[idx[0], idx[1]], 0)
    out = []
    rgb = r.b_rgb.reshape(r.n, r.n, 3)
    objs = ndimage.find_objects(lab)
    for k, sl in enumerate(objs, start=1):
        if sl is None:
            continue
        comp = lab[sl] == k
        area = float(comp.sum()) * r.res * r.res
        if area < min_area:
            continue
        hs = hs_[sl][comp & (cnt[sl] > 0)]
        if hs.size < 4:
            continue
        height = float(np.percentile(hs, 75))
        if height < 2.5:
            continue
        iy, ix = np.nonzero(comp)
        iy, ix = iy + sl[0].start, ix + sl[1].start
        boxes = shapely.box(r.x0 + ix * r.res, r.y0 + iy * r.res, r.x0 + (ix + 1) * r.res, r.y0 + (iy + 1) * r.res)
        poly = shapely.union_all(boxes).simplify(simplify, preserve_topology=True)
        parts = list(poly.geoms) if poly.geom_type == "MultiPolygon" else [poly]
        part = max(parts, key=lambda p: p.area)
        if part.is_empty or part.area < min_area:
            continue
        c = cnt[sl][comp]
        col = rgb[sl][comp].sum(axis=0) / max(1, c.sum())
        base = float(np.median(ground[sl][comp]))
        out.append({"ring": list(part.exterior.coords)[:-1], "heightM": round(height, 1), "groundM": round(base, 2),
                    "areaM2": round(area, 1), "color": hexcolor(col)})
    return out


def extract_trees(r: Raster, ground: np.ndarray, bmask: np.ndarray, min_h: float, window: int):
    top = r.grid(r.v_max)
    chm = np.where(np.isfinite(top), top - ground, 0.0)
    chm = np.where(bmask, 0.0, chm)
    sm = ndimage.gaussian_filter(chm, 1.0)
    canopy = sm > min_h
    peaks = (sm == ndimage.maximum_filter(sm, size=window)) & canopy
    py, px = np.nonzero(peaks)
    if py.size == 0:
        return []
    markers = np.zeros(sm.shape, np.int64)
    markers[py, px] = np.arange(1, py.size + 1)
    # cada célula de copa vai para o máximo mais próximo (Voronoi discreto limitado à copa)
    _, idx = ndimage.distance_transform_edt(markers == 0, return_indices=True)
    owner = markers[idx[0], idx[1]]
    owner = np.where(canopy, owner, 0)
    area = np.bincount(owner.ravel(), minlength=py.size + 1)[1:] * r.res * r.res
    rgb = r.v_rgb.reshape(r.n, r.n, 3)
    cnt = r.grid(r.v_cnt)
    cols = np.zeros((py.size + 1, 3))
    for k in range(3):
        cols[:, k] = np.bincount(owner.ravel(), weights=rgb[..., k].ravel(), minlength=py.size + 1)
    ccount = np.bincount(owner.ravel(), weights=cnt.ravel(), minlength=py.size + 1)
    out = []
    for i in range(py.size):
        rad = math.sqrt(area[i] / math.pi)
        if rad < 0.8:
            continue
        col = cols[i + 1] / max(1.0, ccount[i + 1])
        out.append({"x": r.x0 + (px[i] + 0.5) * r.res, "y": r.y0 + (py[i] + 0.5) * r.res,
                    "heightM": round(float(max(chm[py[i], px[i]], sm[py[i], px[i]])), 1), "crownRadiusM": round(min(rad, 15.0), 1),
                    "groundM": round(float(ground[py[i], px[i]]), 2), "color": hexcolor(col)})
    return out


def run(paths, lat0, lon0, half, res, min_area=12.0, simplify=0.6, min_tree=3.0, window=7):
    to_utm = Transformer.from_crs(4326, SRC_EPSG, always_xy=True)
    e0, n0 = to_utm.transform(lon0, lat0)
    r = Raster(e0, n0, half, res)
    info = []
    for name, las in iter_las(paths):
        used = r.add(np.asarray(las.x), np.asarray(las.y), np.asarray(las.z), np.asarray(las.classification), rgb8(las))
        info.append({"file": name, "points": int(len(las.x)), "inArea": used})
        print(f"  {name}: {len(las.x)} pontos, {used} na área", flush=True)
    ground = ground_model(r)
    buildings = extract_buildings(r, ground, min_area, simplify)
    bmask = r.grid(r.b_cnt) > 0
    trees = extract_trees(r, ground, ndimage.binary_dilation(bmask, iterations=1), min_tree, window)
    return buildings, trees, info, (e0, n0)


def to_geo_doc(buildings, trees, info, res, half):
    to_geo = Transformer.from_crs(SRC_EPSG, 4326, always_xy=True)
    bout = []
    for b in buildings:
        xs, ys = zip(*b["ring"])
        lon, lat = to_geo.transform(xs, ys)
        bout.append({"ring": [[round(la, 7), round(lo, 7)] for la, lo in zip(lat, lon)],
                     **{k: v for k, v in b.items() if k != "ring"}})
    tout = []
    if trees:
        lon, lat = to_geo.transform([t["x"] for t in trees], [t["y"] for t in trees])
        for t, la, lo in zip(trees, lat, lon):
            tout.append({"lat": round(la, 7), "lon": round(lo, 7), **{k: v for k, v in t.items() if k not in ("x", "y")}})
    return {
        "source": "GeoSampa — MDS 2020 (nuvem LiDAR classificada), Prefeitura de São Paulo",
        "url": "https://geosampa.prefeitura.sp.gov.br/",
        "license": "CC BY-SA",
        "attribution": "Prédios e árvores: MDS 2020 GeoSampa © Produzido por SMUL-PMSP-PRODAM - CC-BY-SA",
        "method": f"Raster de {res} m: solo = média da classe 2 (lacunas = solo vizinho); prédios = componentes "
                  "conexos da classe 6 com > 2 m acima do solo, separados onde a altura salta > 2,5 m, contorno simplificado, "
                  "altura = p75 do topo − solo; "
                  "árvores = máximos locais da altura das classes 4/5 acima do solo, raio = √(área da copa/π).",
        "crsSource": f"EPSG:{SRC_EPSG}",
        "resM": res,
        "halfM": half,
        "files": info,
        "retrievedAt": date.today().isoformat(),
        "buildings": bout,
        "trees": tout,
    }


def selftest() -> None:
    """Nuvem sintética: solo inclinado, um prédio de 20x10 m com 9 m e uma árvore de 8 m."""
    import tempfile
    lat0, lon0 = -23.6001178, -46.7201025
    to_utm = Transformer.from_crs(4326, SRC_EPSG, always_xy=True)
    e0, n0 = to_utm.transform(lon0, lat0)
    rng = np.random.default_rng(3)
    m = 120_000
    x = e0 + rng.uniform(-60, 60, m)
    y = n0 + rng.uniform(-60, 60, m)
    gz = 740 + 0.03 * (x - e0)
    z = gz.copy()
    cls = np.full(m, GROUND, np.uint8)
    bld = (np.abs(x - (e0 - 20)) < 10) & (np.abs(y - n0) < 5)
    z[bld] = gz[bld] + 9
    cls[bld] = BUILDING
    d = np.hypot(x - (e0 + 25), y - (n0 + 15))
    tree = d < 4
    z[tree] = gz[tree] + 8 - 0.3 * d[tree]
    cls[tree] = VEG_HIGH
    hdr = laspy.LasHeader(point_format=8, version="1.4")
    hdr.scales = np.array([0.01, 0.01, 0.01])
    hdr.offsets = np.array([e0, n0, 0.0])
    las = laspy.LasData(hdr)
    las.x, las.y, las.z = x, y, z
    las.classification = cls
    las.red = np.where(cls == BUILDING, 200 * 257, 60 * 257).astype(np.uint16)
    las.green = np.full(m, 100 * 257, np.uint16)
    las.blue = np.full(m, 50 * 257, np.uint16)
    with tempfile.TemporaryDirectory() as td:
        f = Path(td) / "MDS_teste.laz"
        las.write(f)
        b, t, info, _ = run([f], lat0, lon0, 70, 1.0)
        assert info[0]["points"] == m, info
        assert len(b) == 1, b
        assert abs(b[0]["heightM"] - 9) < 0.6, b[0]
        assert 170 < b[0]["areaM2"] < 240, b[0]
        assert b[0]["color"].startswith("#c8") or b[0]["color"].startswith("#c7"), b[0]["color"]
        assert len(t) == 1, t
        assert abs(t[0]["heightM"] - 8) < 1.0 and 2.5 < t[0]["crownRadiusM"] < 5, t[0]
        doc = to_geo_doc(b, t, info, 1.0, 70)
        assert abs(doc["trees"][0]["lat"] - lat0) < 0.001 and len(doc["buildings"][0]["ring"]) >= 4
    print("selftest OK")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="*", type=Path)
    ap.add_argument("--venue", type=Path)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--half", type=float, default=650.0)
    ap.add_argument("--res", type=float, default=1.0)
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        selftest()
        return
    if not a.inputs or not a.venue or not a.out:
        ap.error("informe --venue, --out e ao menos um arquivo MDS LAZ/ZIP")
    geo = json.loads(a.venue.read_text(encoding="utf-8"))["geo"]
    b, t, info, _ = run(a.inputs, geo["lat"], geo["lon"], a.half, a.res)
    doc = to_geo_doc(b, t, info, a.res, a.half)
    a.out.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    print(f"{a.out}: {len(b)} prédios, {len(t)} árvores")


if __name__ == "__main__":
    sys.exit(main())
