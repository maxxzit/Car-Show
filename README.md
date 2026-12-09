# Forma GT: Car Show

A mid-engine concept car modelled entirely in code with Forma and Python, then turned into a real-time 3D website.

**Live:** https://maxxzit.github.io/Car-Show/ · **How it was made:** https://maxxzit.github.io/Car-Show/making.html

![Forma GT](renders/forma_gt_hero.png)

## The website
- **Story:** scroll through design, aero, light, doors, interior and night. The camera moves for each chapter,
  and the page ends with a spec sheet and **Build yours**.
- **Build yours:** choose paint, wheel finish, three wheel designs (Classic, Twin-spoke, Turbofan), calliper colour,
  interior, racing stripes, a black or body-colour roof, and the wing on or off.
  **Finish my build** shows a summary with a picture, and gives you a link that reopens the same car
  (for example `?build=verde.gold.turbofan.rosso.cuoio.bianco.body.on#build`).
- **Scenes:** Studio (with a reflective showroom floor), Garage and Dawn. Both use real photo lighting with the
  photo as the backdrop. There is also Night, where the headlights throw beams and the brakes glow.
- **Moments:**
  - Hotspots fly the camera to a detail and explain it.
  - The car can drive in with its wheels turning.
  - The doors open when you click them.
  - Sound is optional and off by default. The engine start, the revs and the door thunks are made
    live in the browser, so there are no audio files.
- **Polish:**
  - A poster image shows while the 3D loads.
  - There is a photo fallback for browsers without 3D support.
  - Links share with a 1200×630 preview image.
  - The page works on phones.

## Files
- `index.html`, `js/site.js`, `js/studio.js`, `js/sound.js`, `css/site.css`: the site. `viewer/` now redirects to it.
- `making.html`: the behind-the-scenes page, with the video clip and gallery.
- `forma_gt.glb`: the model, with 35 parts plus 24 wheel instances across the three wheel designs.
  - Its materials are PBR and it is compressed with `KHR_mesh_quantization`.
  - It is about 1.2 MB.
- `src/gen_body.py`: sculpts the body surface and grille meshes.
- `src/forma_gt.forma`: the full Forma build script (body, details, wheels, alternative wheels).
- `src/optimize_glb.py`: shrinks a Forma GLB export, using pure Python: `python src/optimize_glb.py in.glb out.glb`.
- `assets/hdri/`: lighting photos from [Poly Haven](https://polyhaven.com) (CC0).
  They are loaded only when that scene is picked.
- `renders/`: pictures and the clip, all rendered by the site itself.
- `archive/`: earlier versions of the model.

## Run it locally
    python viewer/server.py
Then open http://localhost:8765/. It needs internet once, to load three.js from the CDN.

URL options:
- `#build` opens the configurator.
- `?scene=night` (or `garage` / `dusk`) picks a scene.
- `?cam=side` picks a camera view.
- `?nofly` skips the intro.
