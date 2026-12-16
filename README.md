# Ramee Royal Udaipur guest map

A portrait web guide for the resort at 24.4941136° N, 73.654232° E. Larger screens present the phone view. The app uses React, TypeScript and Vite. The main map is a touch-controlled Three.js scene with real-time position, search, pins and routes.

## Preview

Use Node 24. Run `npm ci` to install the locked dependencies, then `npm run dev` for development. Run `npm run build` and `npm run preview` to test the compiled site.

The production files in `dist/` are designed for the root of an HTTPS origin. The app, manifest, service worker and event feed use root-relative URLs. A localhost preview works on this computer. Opening the files directly or using an ordinary HTTP address over Wi-Fi will not provide reliable access to [browser location](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition).

## On a phone

- The resort opens in 3D. Drag to pan. Pinch to zoom, twist to rotate and slide two fingers vertically to tilt. Double-tap a free part of the map to zoom in. The initial view looks across the pool toward the courtyard. Tap the compass to return to a north-up overview. For keyboard use, press + or − to zoom, the left or right arrow to rotate and T to change tilt.
- The arrow beside search (**Locate me**) opens the private GPS prompt. Tap **Use my location** to allow tracking on this phone. The blue dot and the projected accuracy area follow the device on the ground. Drag away to explore. Tap the arrow again to resume following. Tap the accuracy badge or the dot to stop. Positions stay on this device. Off-site fixes and readings with poor accuracy are excluded. GPS cannot indicate which floor you are on.
- Tap a marker or search the directory for any of the 23 entries. Additional labels appear as you zoom in. Bookmark a place in the list or its details, then open **Search the resort** and choose **Saved** to find it again. **View route** shows a suggested outdoor walk in the same 3D scene. Set a starting point or use your live position. The crosshair fits the route above the directions card. Walking times assume roughly 70 metres per minute. The route line starts at the nearest path. A visible gap from the dot means the walk begins away from your current fix.
- Tap the layers icon at the right of the search field for **Auto**, **Day**, **Night** or **Satellite**. Auto estimates sunrise and sunset at the resort. Day and night retain your 3D camera. Satellite is an optional flat view of a fixed property image from Esri. The request is independent of the phone's position.
- In layers, turn **Map motion** off to disable ambient movement and camera animation. **Ambient sound** is optional. **Resort films & photos** links to the property videos and gallery. YouTube only loads on selection.
- Use **Events** for the schedule and reminders. The shared JSON feed refreshes each minute. Guests save their own places and reminders in their browser. See [EVENTS.md](EVENTS.md) for publishing and calendar alerts.

## Graphics and GPS

The main map loads Three.js with a still of the actual opening frame while the shaders compile. On HTTPS or localhost with a compatible hardware adapter, [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html) renders the scene with sky and water materials written in [Three Shading Language](https://threejs.org/docs/pages/TSL.html). Unsupported adapters fall back to WebGL 2, then to the illustrated map if 3D cannot start. Check the canvas’s `data-renderer` attribute to identify the active renderer.

[src/flight/registration.ts](src/flight/registration.ts) converts fractional ground pixels to metres east and south of the model origin. [The camera projection](src/flight/projection.ts) anchors live fixes to the ground plane, raises venue pins above rooflines and draws the walking route as a continuous screen overlay. The geographic layout, landscaping and lighting are approximate. The view is an artistic reconstruction from the supplied aerial and [property photos](https://priyankaarjun.com/projects/ramee-royal-resort/). Guests should confirm actual paths and entrances with reception.

## Before guest use

The current build is a working preview. No venue operator has approved the site or confirmed the paths.

1. Walk the main gate, parking, reception, banquet block, lawns, cottages, pool and guest wings with a GPS-enabled phone. Compare the 3D scene and the satellite layer. Confirm room assignments, event entrances, accessible walks and any private or closed paths. The placements of the spa, smaller gardens and indoor facilities are estimates. Do not use these paths for emergency routing.
2. The [architect's project description](https://priyankaarjun.com/projects/ramee-royal-resort/) and [resort directory](https://www.rameehotels.com/ramee-royal-resort-spa-balicha-udaipur-hotels) inform the major zones. The illustrated views exaggerate some features. See [DESIGN.md](DESIGN.md) for the ImageGen prompts. The [Esri World Imagery layer](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) provides the satellite reference. Review imagery and attribution requirements for the guest deployment.
3. Adjust ground anchors, the coverage polygon and outdoor graph in [src/geo.ts](src/geo.ts). Ground coordinates are pixels in the fixed 1280 × 2048 north-up image. Use `grid(latitude, longitude)` to convert measured locations. Each landmark contains the ground x and y followed by illustrated x and y. The artwork uses 992 × 1586 coordinates. Check matching path bends in `walkTies` after edits. Each [place](src/places.ts) specifies a landmark and the nearest outdoor stop.
4. Review the links to the resort gallery and films, confirm the guest desk number and replace the sample [events](public/events.json). See [SOURCES.md](SOURCES.md) for references and photo credits. Rebuild after source edits.
5. Test location and alert permissions on physical iPhones and Android phones at the HTTPS address. Device notifications depend on permission and browser support. The guide needs to remain active for timers. Calendar imports provide a separate reminder if the site closes.

## Checks

Run `npm test` for GPS registration, perspective projection, label placement, gesture handling, route framing, event validation and calendar generation. With the website running, `node tests/interactions.mjs`, `node tests/phone-checks.mjs` and `node tests/mobile-preview.mjs` exercise the interface in Playwright. They default to Chrome on localhost port 5173. Set `PREVIEW_URL` for another origin, `CHROMIUM` for a browser executable and `WEBKIT` for an optional WebKit runner. Test coordinates and clocks are simulated. Screenshots go to the Mac's temporary folder.

Run `node tests/map-3d.mjs` on the compiled preview for day and night camera control, projected GPS, venue details, navigation, and phone sizes. Set `WEBKIT` to a WebKit runner to exercise WebGPU on compatible hardware, or `RENDERER=webgl` to use Chromium. Set `MOTION=on` for animated transitions.

With WebKit and the WebP tools installed, `node tests/posters.mjs` refreshes the two still frames in public/flight. Rebuild after refreshing. `node tests/capture-map.mjs` records [the map preview](previews/map.webp) using a simulated phone position and a fixed clock. It illustrates the interactions and does not measure handset frame rates.
