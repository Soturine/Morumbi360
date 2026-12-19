"""
Converte quadrículas do MDT LiDAR 2017 do GeoSampa (LAZ/LAS, SIRGAS 2000 / UTM 23S, EPSG:31983)
numa grade lat/lon no mesmo formato de venues/<id>/sources/terrain-dem.json, só que com null nas
células sem pontos. build-context.ts usa essa grade onde ela tem cobertura e o SRTM no resto.

O download do GeoSampa passa por um desafio CAPTCHA (Prodam-SP), então ele é MANUAL: o dono baixa
os arquivos no navegador e os passa a esta ferramenta. Ela nunca acessa a rede.

Uso:
  python -I tools/venue-build/lidar/mdt_to_grid.py --venue venues/morumbi/venue.json \
      --out venues/morumbi/sources/terrain-mdt.json  ARQ1.zip [ARQ2.laz ...]
  python -I tools/venue-build/lidar/mdt_to_grid.py --selftest

Dependências: tools/venue-build/lidar/requirements.txt (laspy BSD-2, lazrs MIT/Apache-2.0,
pyproj MIT, numpy BSD-3).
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

SRC_EPSG = 31983  # SIRGAS 2000 / UTM zone 23S


def read_points(paths: list[Path]):
    """Lê x, y, z (EPSG:31983) de .laz/.las ou de .zip contendo .laz/.las. Retorna (xyz, info)."""
    chunks, info = [], []
    for p in paths:
        blobs: list[tuple[str, bytes]] = []
        if p.suffix.lower() == ".zip":
            with zipfile.ZipFile(p) as zf:
                for n in zf.namelist():
                    if n.lower().endswith((".laz", ".las")) and not n.startswith(("/", "..")):
                        blobs.append((n, zf.read(n)))
        else:
            blobs.append((p.name, p.read_bytes()))
        for name, data in blobs:
            las = laspy.read(io.BytesIO(data))
            x, y, z = np.asarray(las.x), np.asarray(las.y), np.asarray(las.z)
            cls = np.asarray(las.classification)
            # MDT já é só terreno; se houver classe 2 (solo), fica só com ela
            keep = cls == 2 if np.any(cls == 2) else np.ones(len(x), bool)
            chunks.append(np.column_stack([x[keep], y[keep], z[keep]]))
            info.append({"file": name, "points": int(len(x)), "kept": int(keep.sum())})
    if not chunks:
        raise SystemExit("nenhum arquivo LAZ/LAS encontrado nas entradas")
    return np.vstack(chunks), info


def grid(xyz: np.ndarray, lat0: float, lon0: float, half_m: float, step_m: float):
    """Média dos pontos por célula numa grade lat/lon centrada em (lat0, lon0)."""
    to_geo = Transformer.from_crs(SRC_EPSG, 4326, always_xy=True)
    lon, lat = to_geo.transform(xyz[:, 0], xyz[:, 1])
    dlat = step_m / 111_320.0
    dlon = step_m / (111_320.0 * math.cos(math.radians(lat0)))
    n = int(round(2 * half_m / step_m)) + 1
    lats = lat0 + half_m / 111_320.0 - np.arange(n) * dlat  # decrescente (norte → sul)
    lons = lon0 - half_m / (111_320.0 * math.cos(math.radians(lat0))) + np.arange(n) * dlon
    iy = np.rint((lats[0] - lat) / dlat).astype(np.int64)
    ix = np.rint((lon - lons[0]) / dlon).astype(np.int64)
    ok = (iy >= 0) & (iy < n) & (ix >= 0) & (ix < n)
    flat = iy[ok] * n + ix[ok]
    s = np.bincount(flat, weights=xyz[ok, 2], minlength=n * n)
    c = np.bincount(flat, minlength=n * n)
    elev = np.full(n * n, np.nan)
    elev[c > 0] = s[c > 0] / c[c > 0]
    elev = elev.reshape(n, n)
    # preenche buracos isolados (até 2 passes, vizinhança 3x3) sem extrapolar bordas grandes
    for _ in range(2):
        nan = np.isnan(elev)
        if not nan.any():
            break
        pad = np.pad(elev, 1, constant_values=np.nan)
        stack = np.stack([pad[dy:dy + n, dx:dx + n] for dy in range(3) for dx in range(3)])
        cnt = np.sum(~np.isnan(stack), axis=0)
        mean = np.where(cnt > 0, np.nansum(stack, axis=0) / np.maximum(cnt, 1), np.nan)
        fill = nan & (cnt >= 5)
        elev[fill] = mean[fill]
    return lats, lons, elev, int(ok.sum())


def write(out: Path, lats, lons, elev, info, used: int, step_m: float):
    rows = [[None if math.isnan(v) else round(float(v), 2) for v in row] for row in elev]
    cov = float(np.mean(~np.isnan(elev)))
    doc = {
        "source": "GeoSampa — MDT (Modelo Digital do Terreno) do levantamento LiDAR 2017, PMSP",
        "url": "https://geosampa.prefeitura.sp.gov.br/",
        "attribution": "Relevo: MDT LiDAR 2017, Prefeitura de São Paulo (GeoSampa)",
        "note": "Pontos de terreno (sem edificações/vegetação); precisão declarada ~10 cm; grade = média por célula. "
                "Células sem pontos = null. Download manual (o portal exige CAPTCHA).",
        "crsSource": f"EPSG:{SRC_EPSG}",
        "stepM": step_m,
        "coverage": round(cov, 4),
        "files": info,
        "pointsUsed": used,
        "retrievedAt": date.today().isoformat(),
        "lats": [round(float(v), 7) for v in lats],
        "lons": [round(float(v), 7) for v in lons],
        "elevM": rows,
    }
    out.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    print(f"{out}: {len(lats)}x{len(lons)} células, cobertura {cov:.1%}, {used} pontos usados")


def selftest() -> None:
    """Gera um LAZ sintético (plano inclinado conhecido) perto do Morumbi e confere a grade."""
    import tempfile
    lat0, lon0 = -23.6001178, -46.7201025
    to_utm = Transformer.from_crs(4326, SRC_EPSG, always_xy=True)
    e0, n0 = to_utm.transform(lon0, lat0)
    rng = np.random.default_rng(7)
    m = 40_000
    x = e0 + rng.uniform(-120, 120, m)
    y = n0 + rng.uniform(-120, 120, m)
    z = 750 + 0.05 * (x - e0) - 0.02 * (y - n0)  # 5% para leste, 2% descendo para norte
    hdr = laspy.LasHeader(point_format=3, version="1.2")
    hdr.scales = np.array([0.01, 0.01, 0.01])
    hdr.offsets = np.array([e0, n0, 0.0])
    las = laspy.LasData(hdr)
    las.x, las.y, las.z = x, y, z
    las.classification = np.full(m, 2, np.uint8)
    with tempfile.TemporaryDirectory() as td:
        f = Path(td) / "MDT_teste.laz"
        las.write(f)
        zp = Path(td) / "MDT_teste.zip"
        with zipfile.ZipFile(zp, "w") as zf:
            zf.write(f, f.name)
        xyz, info = read_points([zp])
        assert info[0]["points"] == m, info
        lats, lons, elev, used = grid(xyz, lat0, lon0, 150, 4)
        assert used == m
        # o centro deve ficar a ~750 m e o gradiente leste deve ser ~+0.05 m/m
        c = len(lats) // 2
        assert abs(elev[c, c] - 750) < 0.3, elev[c, c]
        east = elev[c, c + 10] - elev[c, c - 10]
        assert abs(east - 0.05 * 80) < 0.4, east
        north = elev[c - 10, c] - elev[c + 10, c]  # linha menor = mais ao norte
        assert abs(north - (-0.02) * 80) < 0.4, north
        assert np.isnan(elev[0, 0])  # fora da nuvem fica sem dado
        out = Path(td) / "out.json"
        write(out, lats, lons, elev, info, used, 4)
        doc = json.loads(out.read_text(encoding="utf-8"))
        assert doc["elevM"][0][0] is None and 0.2 < doc["coverage"] < 0.8
    print("selftest OK")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="*", type=Path)
    ap.add_argument("--venue", type=Path, help="venue.json (usa geo.lat/geo.lon como centro)")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--half", type=float, default=650.0, help="meia-largura da grade em metros")
    ap.add_argument("--step", type=float, default=2.0, help="passo da grade em metros")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        selftest()
        return
    if not a.inputs or not a.venue or not a.out:
        ap.error("informe --venue, --out e ao menos um arquivo LAZ/LAS/ZIP")
    geo = json.loads(a.venue.read_text(encoding="utf-8"))["geo"]
    xyz, info = read_points(a.inputs)
    lats, lons, elev, used = grid(xyz, geo["lat"], geo["lon"], a.half, a.step)
    if used == 0:
        raise SystemExit("nenhum ponto caiu na área do estádio: confira as quadrículas baixadas")
    write(a.out, lats, lons, elev, info, used, a.step)


if __name__ == "__main__":
    sys.exit(main())
