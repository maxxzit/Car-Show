# Forma GT

A mid-engine sports car built with Forma, with a realistic real-time studio renderer.

## Files
- `forma_gt_v3.glb` - the current model (26 named parts + 16 wheel instances, PBR materials). Opens in any glTF viewer.
  v3 adds door shut-lines, a real recessed intake with a crosshatch grille, black wheel-well liners,
  aero mirrors with bezels, and hollow tyres so the spokes show cleanly.
- `forma_gt_v2.glb` - the previous version.
- `renders/` - studio and night renders produced by the viewer.
- `viewer/` - three.js studio: clear-coat paint, image-based reflections, soft shadows,
  ambient occlusion, glowing lamps with bloom, paint and wheel colour picker, night mode, camera presets.
- `src/gen_body.py` - generates the sculpted body surface (`src/body.obj`, including the recessed nose intake)
  and the grille meshes (`grille_back.obj`, `grille_mesh.obj`).
- `src/forma_gt.forma` - the full Forma build script (run in 3 parts: body, details, wheels) that loads
  those meshes and cuts arches, light pockets, door seams and intakes into them.
- `forma_gt.glb/.obj/.stl`, `forma_gt_hero.png`, `forma_gt_views.png` - the first version, kept for comparison.

## Run the studio viewer
    python viewer/server.py
then open http://localhost:8765/viewer/ (needs internet once to load three.js from the CDN).
"Save photo" writes a PNG into `renders/`.
