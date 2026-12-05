# Palm Bay 3D foundation

The recoverable Version 0.4 checkpoint is commit `6af542d2da50c664c32da27eab0bb0c3301021ca`, the parent of the 0.5.0 update. It includes the original single-file 2D release and can be checked out independently. The 0.5.0 preview still includes that Canvas renderer under **Settings → World view → Classic 2D**.

## Boundaries

- `index.html` owns the shared map, character collision and routing, timer, browser input, UI and original Canvas renderer.
- `world3d.mjs` owns the Babylon scene, procedural geometry, WebGL input and camera, and graphics quality. It receives the shared map once and a read-only view of the current frame. Picking a plot hands its existing ID back to the game. The module holds no game saves or account credentials.
- `economy.js` validates the existing save format and settles months. It uses the same plot IDs, market formula, rent and construction rules as 0.4.
- `accounts.js` owns Google authentication and the original cloud synchronization protocol. `audio.js` owns existing sound cues, ambience and preferences.

The 3D engine loads after an existing guest or account save has been validated. Switching views retains the current state. A missing engine, unsupported WebGL, lost context, or renderer exception leaves play available in 2D. Graphics preferences are stored separately from game progress.

Babylon.js is pinned to 8.0.0 and loaded only when needed. Static geometry batches use thin instances. Low quality reduces resolution and disables shadow maps. Balanced adjusts resolution when frame rates fall and uses a cached shadow map on hardware-accelerated desktop WebGL. High quality enables a larger shadow map. The site remains static and uses the existing Vercel deployment and OAuth origin.

## Controls

Use WASD, arrows or the mobile joystick to move relative to the camera. Click or tap a destination or property sign to route to it. Use E or Inspect near a plot. Drag to orbit, use Q and R on a keyboard, and pinch, scroll or use Settings to zoom.
