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

## Version 0.5.2

The rollback checkpoint for this expansion is the Version 0.5.1 development commit 1efc3036abb70b3b0d920b50bca1d4e9ea64252e. The world spans 102 × 102 game units with seven new districts. The canonical catalog is in city.js and market.js owns discovery, parcel inspections, apartment selection and portfolio screens. Original parcel IDs 0–8 retain their coordinates and rules. New units occupy IDs 9–159 and are grouped by physical parcel.

The saved game JSON carries worldVersion 2 while the Supabase row schema version stays unchanged. Nine-property saves initialize the additional catalog entries as unowned and preserve the original cash, clock and ledger. Capital invested for legacy holdings is estimated from the information available in their saves. Cloud authentication and sync use the same interface as before.

Art uses original procedural geometry and textures, with no imported models, external texture packs or licensed audio additions. Distant property models simplify before unloading. Terrain and main roads remain batched, while active parcel models and signs load near the player. Classic 2D supports the same expanded property catalog and collision map with simplified graphics.

## Version 0.5.3

The rollback checkpoint is the Version 0.5.2 development commit a99485b55b8d72d2957e8fbd98fbee292979e4e6. Finance opens My vehicles. From the garage, navigate to Palm Bay Motor House, an owned vehicle, or one of three fuel and service stops. The dealership displays original fictional models and updates its central display to match the selected model and paint.

Enter an owned parked vehicle with E or the contextual touch button. Use WASD or arrows, Space for handbrake, H for horn, F for service, and E to exit after slowing down. On touchscreens, the driving HUD replaces the walking joystick. A map selection remains a waypoint while driving. Third-person orbit and zoom still work. If access is blocked, the garage can recover an owned vehicle to a free showroom bay.

Vehicle data and pure driving calculations are in vehicle-data.js. Vehicle interactions and HUD are in vehicles.js. Vehicle sound synthesis uses the existing settings and effects bus through vehicle-audio.js. world3d.mjs builds and animates the original procedural vehicles. No third-party vehicle meshes, brands, or audio files were added. Classic 2D retains vehicle ownership and driving with simplified visuals.

Game JSON advances to worldVersion 3. Earlier saves load with empty garages, and the original player-save table, row schema version, account permissions and credentials are unchanged. Vehicle purchases and sales are capital flows. Fuel, service fees and maintenance are cash expenses. Monthly depreciation and condition changes affect vehicle asset value separately.
