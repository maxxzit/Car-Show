# Forma GT — Car Show

A mid-engine sports car modelled with Forma, shown in a real-time 3D studio in the browser.

**Live:** https://maxxzit.github.io/Car-Show/

![Forma GT](renders/forma_gt_hero.png)

## What you can do in the show
- **Paint and wheels:** 7 paint colours (metallic flake under a clear coat) and 4 wheel finishes.
- **Scenes:** Studio, Garage, Dusk and Night. At night the headlights throw beams, the tail light glows
  and the brake discs glow hot.
- **Car:** click a door, or press **Doors**, to swing both doors up. **Spin wheels** turns the wheels
  (the callipers stay put, as on a real car). **Turntable** slowly orbits the camera.
- **Camera:** 3/4 front, 3/4 rear, side, low, top and interior presets. Drag to orbit, scroll or pinch to zoom.
  The page opens with a short fly-in and has a fullscreen button.
- **Save photo:** downloads a PNG of the current view. When run locally with `viewer/server.py` it saves into `renders/`.
- **Phones:** the controls fold into an **Options** panel and the camera pulls back to fit tall screens.
  Rendering quality is lowered on phones to keep it smooth.

## Files
- `forma_gt.glb`: the current model (v4). It has 34 named parts plus 16 wheel instances, with PBR materials,
  and opens in any glTF viewer. Its mesh data is compressed with `KHR_mesh_quantization`, which three.js,
  Blender and most viewers support. It is about 1 MB, or about 0.5 MB as served.
  - v4 adds separate doors that open, with their windows, handles, apertures and carbon sills.
  - It also adds teardrop mirrors on stalks, bolstered bucket seats, a gauge binnacle, a centre screen and a console.
- `viewer/`: the three.js studio, with image-based reflections, soft shadows, ambient occlusion and bloom.
- `src/gen_body.py`: generates the sculpted body surface (`src/body.obj`, including the recessed nose intake)
  and the grille meshes (`grille_back.obj`, `grille_mesh.obj`).
- `src/forma_gt.forma`: the full Forma build script, run in 3 parts (body, details, wheels). It loads those
  meshes and cuts the arches, light pockets, doors and intakes into them. Replace `C:/path/to/Forma/src/`
  with where this folder lives on your machine.
- `src/optimize_glb.py`: shrinks a Forma GLB export, using pure Python with no dependencies:
  `python src/optimize_glb.py in.glb out.glb`.
- `renders/`: renders taken in the viewer.
- `archive/`: earlier versions (v1, v2, v3), kept for comparison.

## Run it locally
    python viewer/server.py
Then open http://localhost:8765/viewer/. It needs internet once, to load three.js from the CDN.

Useful URL options: `?scene=night` (or `garage` / `dusk`), `?cam=side` and `?nofly` (skips the intro).
