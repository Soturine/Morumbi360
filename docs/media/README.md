# Imagens do README

Geradas pelo próprio app, sem edição. Para refazer:

1. Gerar o build: `npm run build` em `apps/web`. O preview do Playwright serve o `dist`.
2. Capturar em `apps/web`: `MEDIA_DIR=<pasta> npx playwright test e2e/media.spec.ts `.
   - Desktop: capturas `01`–`07` e 36 quadros da órbita em `<pasta>/orbit/`.
   - Celular emulado (Pixel 7): capturas `08`–`10`.
3. Montar o GIF com ffmpeg (520 px, 10 quadros por segundo, 64 cores, ~3,4 MB):

   ```sh
   ffmpeg -y -framerate 10 -i <pasta>/orbit/%03d.png \
     -vf "scale=520:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" \
     docs/media/orbita.gif
   ```

4. Copiar as capturas `01`–`10` para esta pasta.

Direitos: o escudo e o letreiro do clube não aparecem (ADR-030). Mapa: © OpenStreetMap contributors (ODbL). Relevo, prédios e árvores: © Produzido por SMUL-PMSP-PRODAM - CC-BY-SA (GeoSampa).
