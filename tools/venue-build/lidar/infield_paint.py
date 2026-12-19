"""
Lê, na nuvem LiDAR colorida do MDS 2020 do GeoSampa, o entorno do gramado: o fosso (pelo relevo) e a
pintura da faixa entre a pista e o fosso (pela cor), e grava polígonos no frame do campo.

Frame do campo: igual a packages/stadium-core/src/geometry/frames.ts (ENU exato via ECEF no elipsoide WGS84,
girado pelo azimute do eixo do campo; x = leste, z = norte do campo). Altura relativa ao gramado
(mediana dos pontos sobre o gramado).

Entradas:
  - quadrículas MDS_*.laz/.zip que cobrem o estádio;
  - recorte (JSON de tools/venue-build/lidar/export-infield-clip.ts): borda externa da pista e borda interna do anel.
Saída (JSON): { moat: {parts, depthM}, base: polígonos de grama, paints: [{cls, color, polygon}] }.

Licença dos dados: CC BY-SA, "© Produzido por SMUL-PMSP-PRODAM - CC-BY-SA". Download manual (CAPTCHA).

Uso:
  node tools/venue-build/lidar/export-infield-clip.ts venues/morumbi/venue.json clip.json
  python -I tools/venue-build/lidar/infield_paint.py --clip clip.json --out venues/morumbi/sources/lidar-infield.json \
      venues/morumbi/sources/geosampa/mds/3315-164.zip venues/morumbi/sources/geosampa/mds/3315-163.zip
  python -I tools/venue-build/lidar/infield_paint.py --selftest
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
from shapely.geometry import Polygon
from shapely.ops import unary_union

ISOLATED_MAX_M2 = 12.0  # mancha preta/cinza menor que isso só vale se encostar numa onda
TOUCH_M = 0.75

A_WGS84 = 6378137.0
F_WGS84 = 1 / 298.257223563
E2 = F_WGS84 * (2 - F_WGS84)

# classes de cor da faixa (centros iniciais em RGB 0–255; refinados pelos próprios dados)
CLASSES = {
    "grass": (95, 120, 95),
    "white": (205, 205, 200),
    "black": (60, 62, 70),
    "red": (175, 95, 85),
    "concrete": (170, 165, 155),
}


def ecef(lat, lon):
    la, lo = np.radians(lat), np.radians(lon)
    n = A_WGS84 / np.sqrt(1 - E2 * np.sin(la) ** 2)
    return n * np.cos(la) * np.cos(lo), n * np.cos(la) * np.sin(lo), n * (1 - E2) * np.sin(la)


def to_field(lat, lon, geo):
    """lat/lon → frame do campo [x, z] (mesma matemática de frames.ts: geoToEnu + enuToField)."""
    px, py, pz = ecef(lat, lon)
    qx, qy, qz = ecef(np.array(geo["lat"]), np.array(geo["lon"]))
    dx, dy, dz = px - qx, py - qy, pz - qz
    la, lo = math.radians(geo["lat"]), math.radians(geo["lon"])
    east = -math.sin(lo) * dx + math.cos(lo) * dy
    north = -math.sin(la) * math.cos(lo) * dx - math.sin(la) * math.sin(lo) * dy + math.cos(la) * dz
    b = math.radians(geo["fieldBearingDeg"])
    x = east * math.cos(b) - north * math.sin(b)
    z = east * math.sin(b) + north * math.cos(b)
    return x, z


def iter_las(paths):
    for p in paths:
        if p.suffix.lower() == ".zip":
            with zipfile.ZipFile(p) as zf:
                for name in zf.namelist():
                    if name.lower().endswith((".laz", ".las")) and not name.startswith(("/", "..")):
                        yield laspy.read(io.BytesIO(zf.read(name)))
        else:
            yield laspy.read(p)


def rasterize(paths, geo, half, res, src_epsg=31983):
    """Raster no frame do campo: cor e altura do ponto mais alto por célula. Linha 0 = +z (norte)."""
    to_geo = Transformer.from_crs(src_epsg, 4326, always_xy=True)
    n = int(round(2 * half / res))
    top = np.full(n * n, -np.inf)
    rgb = np.zeros((n * n, 3))
    for las in iter_las(paths):
        lon, lat = to_geo.transform(np.asarray(las.x), np.asarray(las.y))
        x, z = to_field(lat, lon, geo)
        ok = (np.abs(x) < half) & (np.abs(z) < half)
        if not ok.any():
            continue
        ix = ((x[ok] + half) / res).astype(np.int64)
        iz = ((half - z[ok]) / res).astype(np.int64)
        flat = iz * n + ix
        zz = np.asarray(las.z)[ok]
        col = np.column_stack([np.asarray(las.red)[ok], np.asarray(las.green)[ok], np.asarray(las.blue)[ok]]).astype(float)
        if col.max() > 255:
            col /= 257.0
        order = np.argsort(zz)  # o último escrito (mais alto) vence
        flat, zz, col = flat[order], zz[order], col[order]
        better = zz >= top[flat]
        top[flat[better]] = zz[better]
        rgb[flat[better]] = col[better]
    top = top.reshape(n, n)
    rgb = rgb.reshape(n, n, 3)
    empty = ~np.isfinite(top)
    if empty.all():
        raise SystemExit("nenhum ponto na área do estádio")
    idx = ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True)
    return top[tuple(idx)], rgb[tuple(idx)]


def cell_polygons(mask, half, res, simplify):
    """Máscara booleana (linha 0 = +z) → polígonos no frame do campo."""
    lab, nlab = ndimage.label(mask)
    out = []
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        if sl is None:
            continue
        comp = lab[sl] == k
        iz, ix = np.nonzero(comp)
        iz, ix = iz + sl[0].start, ix + sl[1].start
        x0 = -half + ix * res
        z1 = half - iz * res
        boxes = shapely.box(x0, z1 - res, x0 + res, z1)
        poly = shapely.union_all(boxes).simplify(simplify, preserve_topology=True)
        for g in (list(poly.geoms) if poly.geom_type == "MultiPolygon" else [poly]):
            out.extend(without_holes(g))
    return out


def without_holes(p: Polygon, depth: int = 0) -> list[Polygon]:
    """Divide um polígono com furos em pedaços sem furo (o contrato de pintura de piso não aceita furos):
    corta por uma reta vertical que passa pelo primeiro furo e repete em cada metade."""
    if not p.interiors or depth > 12:
        return [p]
    hx = Polygon(p.interiors[0]).representative_point().x
    minx, miny, maxx, maxy = p.bounds
    out = []
    for box in (shapely.box(minx - 1, miny - 1, hx, maxy + 1), shapely.box(hx, miny - 1, maxx + 1, maxy + 1)):
        part = p.intersection(box)
        for g in (part.geoms if hasattr(part, "geoms") else [part]):
            if g.geom_type == "Polygon" and g.area > 0.01:
                out.extend(without_holes(g, depth + 1))
    return out


def ring(p: Polygon):
    return [[round(x, 2), round(z, 2)] for x, z in list(p.exterior.coords)[:-1]]


def extract(top, rgb, clip, half, res, min_area=3.0, simplify=0.25, debug_png=None):
    n = top.shape[0]
    xs = -half + (np.arange(n) + 0.5) * res
    zs = half - (np.arange(n) + 0.5) * res
    X, Z = np.meshgrid(xs, zs)
    pts = shapely.points(X.ravel(), Z.ravel())
    track = Polygon(clip["trackOuter"])
    inner = Polygon(clip["bowlInner"])
    in_track = shapely.contains(track, pts).reshape(n, n)
    in_track_inner = shapely.contains(Polygon(clip["trackInner"]), pts).reshape(n, n) if "trackInner" in clip else np.zeros((n, n), bool)
    in_inner = shapely.contains(inner, pts).reshape(n, n)
    hl, hw = clip["field"]["lengthM"] / 2, clip["field"]["widthM"] / 2
    on_pitch = (np.abs(X) < hw - 2) & (np.abs(Z) < hl - 2)
    pitch_level = float(np.median(top[on_pitch]))
    h = ndimage.median_filter(top - pitch_level, size=3)

    # fosso: abaixo de −1,25 m, dentro da borda interna do anel e fora da pista. Não é um anel fechado
    # (nas cabeceiras sem térreo ele não existe): ficam todos os trechos com mais de 20 m².
    # as áreas pintadas de preto leem ~0,8–1,1 m abaixo do gramado no LiDAR; o fosso, ~1,6 m: corte em −1,25 m
    moat_mask = (h < -1.25) & in_inner & ~in_track & ~on_pitch
    moat_mask = ndimage.binary_opening(moat_mask, iterations=1)
    lab, nlab = ndimage.label(moat_mask)
    if nlab == 0:
        raise SystemExit("fosso não encontrado")
    sizes = ndimage.sum(moat_mask, lab, range(1, nlab + 1))
    keep = [k + 1 for k, sz in enumerate(sizes) if sz * res * res > 20]
    moat_mask = np.isin(lab, keep)
    depth = float(np.percentile(h[moat_mask], 10))
    moat_polys = [p for p in cell_polygons(moat_mask, half, res, simplify) if p.area > 20]

    # faixa entre a pista e o fosso
    # faixa externa (entre a pista e o fosso) + cabeceiras internas (entre a linha de fundo + 2 m e a pista);
    # as laterais internas (entre a linha lateral e a pista) ficam com as faixas lidas em fotos
    hl_end = clip["field"]["lengthM"] / 2 + 2
    ends = in_track_inner & (np.abs(Z) > hl_end)
    # objetos em relevo (escudo, bancos, estruturas) não são pintura: > 0,2 m acima do chão local (mediana de 10 m)
    local = ndimage.median_filter(h, size=int(round(10 / res)) | 1)
    raised = ndimage.binary_dilation((h - local) > 0.2, iterations=2)
    region = ((in_inner & ~in_track) | ends) & ~ndimage.binary_dilation(moat_mask, iterations=2)
    # base de grama: toda a faixa (inclusive sob objetos em relevo); pintura: só onde é chão
    base_band = ndimage.binary_opening(region & (h < 2.0), iterations=1)
    band = ndimage.binary_opening(region & ~raised & (h > -1.25) & (h < 0.6), iterations=1)
    # classificação por regras de cor (robusta a sombra e concreto, ao contrário de k-means):
    # branco = claro e neutro; preto = escuro; vermelho = R domina; grama = G domina; resto = concreto/outros
    sm = ndimage.median_filter(rgb, size=(5, 5, 1))
    R, G, B = sm[..., 0], sm[..., 1], sm[..., 2]
    V = sm.mean(-1)
    chroma = sm.max(-1) - sm.min(-1)
    cls_img = np.full(band.shape, -1)
    rules = [
        ("white", (V > 185) & (chroma < 30)),
        ("black", (((V < 100) & (chroma < 40)) | ((V < 125) & (B >= R - 3))) & (G <= np.maximum(R, B) + 6)),  # cinza-azulado escuro, não verde
        ("red", (R - G > 28) & (R - B > 28)),
        ("grass", (G >= R) & (G > B + 4)),
        ("concrete", np.ones_like(band)),
    ]
    order = ["grass", "white", "black", "red", "concrete"]
    for name, rule in reversed(rules):  # o primeiro da lista vence
        cls_img[band & rule] = order.index(name)
    centers = np.array([sm[cls_img == k].mean(0) if np.any(cls_img == k) else np.array(CLASSES.get(nm, (170, 165, 155)), float)
                        for k, nm in enumerate(order)])
    if debug_png:
        from PIL import Image
        pal = np.array([(70, 140, 70), (240, 240, 240), (10, 10, 10), (200, 30, 40), (150, 140, 130)], np.uint8)
        img = np.zeros(band.shape + (3,), np.uint8) + 40
        img[cls_img >= 0] = pal[cls_img[cls_img >= 0]]
        img[moat_mask] = (0, 60, 160)
        Image.fromarray(np.concatenate([np.clip(sm, 0, 255).astype(np.uint8), img], axis=1)).save(debug_png)
    names = order
    polys: dict[str, list[Polygon]] = {}
    for k, name in enumerate(names):
        if name == "grass":
            continue
        # preto pega sombra da arquibancada em manchas pequenas: abertura mais forte
        mask = ndimage.binary_opening(cls_img == k, iterations=3 if name == "black" else 1)
        polys[name] = [p for p in cell_polygons(mask, half, res, simplify) if p.area >= min_area]
    # Mancha pequena preta ou cinza solta na grama é sombra, câmera ou gente, não pintura:
    # só fica se encostar numa onda vermelha ou branca.
    waves = unary_union(polys.get("red", []) + polys.get("white", []))
    paints = []
    for k, name in enumerate(names):
        for p in polys.get(name, []):
            if name in ("black", "concrete") and p.area < ISOLATED_MAX_M2 and (waves.is_empty or p.distance(waves) > TOUCH_M):
                continue
            paints.append({"cls": name, "color": "#%02x%02x%02x" % tuple(int(round(c)) for c in centers[k]), "areaM2": round(p.area, 1), "polygon": ring(p)})
    base_polys = [p for p in cell_polygons(ndimage.binary_closing(base_band, iterations=3) & region, half, res, simplify) if p.area > 50]
    return {
        "pitchLevelElevM": round(pitch_level, 2),
        "moat": {"parts": [ring(p) for p in moat_polys], "depthM": round(depth, 2), "areaM2": round(sum(p.area for p in moat_polys), 1)},
        "base": [{"color": "#%02x%02x%02x" % tuple(int(round(c)) for c in centers[names.index("grass")]), "polygon": ring(p)} for p in base_polys],
        "paints": paints,
        "classColors": {nm: "#%02x%02x%02x" % tuple(int(round(c)) for c in centers[i]) for i, nm in enumerate(names)},
    }


def selftest():
    """Raster sintético: pista retangular, fosso em anel, faixa de grama com uma mancha branca e uma preta."""
    half, res = 60.0, 0.25
    n = int(2 * half / res)
    xs = -half + (np.arange(n) + 0.5) * res
    zs = half - (np.arange(n) + 0.5) * res
    X, Z = np.meshgrid(xs, zs)
    top = np.full((n, n), 740.0)
    rgb = np.zeros((n, n, 3)) + CLASSES["grass"]
    r = np.hypot(X / 1.2, Z)
    top[(r > 44) & (r < 48)] = 738.4  # fosso
    rgb[(np.abs(X) < 30) & (np.abs(Z) < 30)] = (150, 70, 60)  # pista
    rgb[(X > 33) & (X < 37) & (np.abs(Z) < 4)] = CLASSES["white"]
    rgb[(X < -33) & (X > -38) & (np.abs(Z) < 6)] = CLASSES["black"]
    rgb[(X > 33) & (X < 35.5) & (Z > 15) & (Z < 17.5)] = CLASSES["black"]  # mancha solta: sai
    rgb[(X >= 37) & (X < 39.5) & (Z > -1) & (Z < 1.5)] = CLASSES["black"]  # encosta na onda branca: fica
    sq = lambda s: [[-s, -s], [s, -s], [s, s], [-s, s]]
    clip = {"trackOuter": sq(30), "bowlInner": [[57 * math.cos(a), 48 * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 120, endpoint=False)],
            "field": {"lengthM": 40, "widthM": 30}}
    out = extract(top, rgb, clip, half, res)
    assert abs(out["moat"]["depthM"] + 1.6) < 0.2, out["moat"]["depthM"]
    whites = [p for p in out["paints"] if p["cls"] == "white"]
    blacks = [p for p in out["paints"] if p["cls"] == "black"]
    assert len(whites) == 1 and abs(whites[0]["areaM2"] - 32) < 6, whites
    assert len(blacks) == 2, blacks
    small, big = sorted(p["areaM2"] for p in blacks)
    assert 3 < small < 7 and abs(big - 60) < 8, blacks  # ~5 m² junto da onda e ~60 m²
    assert all(p["polygon"][0][1] < 10 for p in blacks), "mancha solta deveria sair"
    assert len(out["moat"]["parts"]) >= 1 and out["moat"]["areaM2"] > 500, out["moat"]["areaM2"]
    # conversão de coordenadas: a origem cai em (0, 0)
    x, z = to_field(np.array([-23.6]), np.array([-46.72]), {"lat": -23.6, "lon": -46.72, "fieldBearingDeg": 352.8})
    assert abs(float(x[0])) < 1e-6 and abs(float(z[0])) < 1e-6
    print("selftest OK")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="*", type=Path)
    ap.add_argument("--clip", type=Path)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--half", type=float, default=140.0)
    ap.add_argument("--res", type=float, default=0.25)
    ap.add_argument("--debug-png", type=Path, help="grava cor suavizada + classes lado a lado")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        selftest()
        return
    if not a.inputs or not a.clip or not a.out:
        ap.error("informe --clip, --out e as quadrículas MDS")
    clip = json.loads(a.clip.read_text(encoding="utf-8"))
    top, rgb = rasterize(a.inputs, clip["geo"], a.half, a.res)
    doc = extract(top, rgb, clip, a.half, a.res, debug_png=a.debug_png)
    doc = {
        "source": "GeoSampa — MDS 2020 (nuvem LiDAR classificada com cor), Prefeitura de São Paulo",
        "license": "CC BY-SA",
        "attribution": "© Produzido por SMUL-PMSP-PRODAM - CC-BY-SA",
        "method": f"Raster de {a.res} m no frame do campo (ponto mais alto por célula). Fosso = trechos abaixo de "
                  "−1,25 m do gramado entre a pista e a borda interna do anel (pintura preta lê ~1 m abaixo). Pintura = regras de cor (grama, branco, "
                  "preto, vermelho, concreto) sobre cor com mediana 5×5 na faixa entre a pista e o fosso; polígonos simplificados a 0,25 m.",
        "venueId": clip["venueId"],
        "retrievedAt": date.today().isoformat(),
        **doc,
    }
    a.out.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    print(f"{a.out}: fosso {doc['moat']['areaM2']} m² (prof. {doc['moat']['depthM']} m), {len(doc['paints'])} manchas, cores {doc['classColors']}")


if __name__ == "__main__":
    sys.exit(main())
