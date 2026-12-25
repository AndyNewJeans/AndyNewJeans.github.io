# Portfolio architecture audit

> This audit records the earlier design. See the [current module guide](../README.md#where-to-make-changes) for the code as it works today.

24 December 2026 · working tree based on `df210f4` · before implementation

The highest priority is to give each state transition one owner. The current UI is the acceptance baseline. Retain the room slides, fixed basin, rain, toy motion, bilingual copy, focus behavior, reduced motion, light and dark modes, toolkit previews, project demos and toast layout. Keep the existing module directions in `.fallowrc.json` and leave the vendored glass kit untouched.

## Evidence and scope

- The source under review includes 100 changed, removed or untracked paths relative to Git. Reviewing HEAD alone misses the current design.
- The last local build passed lint, type checking, privacy, budgets, 76 unit tests and 19 Chromium tests. Entry JavaScript measured 190.86 KiB gzip against a 195 KiB limit. All JavaScript and CSS together measured 238.31 KiB gzip against 250 KiB. Preserve these gates.
- Fallow 3.54.0 reported one dependency rule violation and no cycles. Its four dead-code findings include that same violation, two reports for one obsolete export and one unused class method. It estimated 0.49% duplicated lines. The largest problems are ownership, lifecycle and verification gaps. A repository-wide rewrite for text duplication would have little benefit.
- Reproduction below uses the public simulation interface. Other failure paths are source findings unless explicitly described as observed. An allocation failure on a physical device has not been reproduced.

## A · Input ownership and navigation

### A1 · High · A second touch can strand a toy

In `src/engine/worldSimulation.ts`, `pointerDownToy` accepts a new owner while a drag exists. Each body keeps a separate flag and only one drag record can receive a release. `src/features/world/useWorldInteractions.ts` takes pointer capture before the engine accepts a press. The hook also holds a second dragging ID. Docked navigation treats any primary-button release over a toy as activation. `ToyVessel.tsx` handles cancellation but lacks lost-capture recovery.

Reproduced at 390 × 844 using two distinct pointers, each pressed at its toy's center. Both presses returned true. Releasing About returned `noop`, releasing Stack returned `click`, and About remained flagged as dragging after the next step.

```ts
const sim = new WorldSimulation(390, 844)
for (const [id, pointer] of [['about', 1], ['stack', 2]] as const) {
  const { x, y } = sim.getBody(id)
  sim.pointerDownToy(id, pointer, x, y, 10)
}
sim.pointerUpToy('about', 1, false, 40)
sim.pointerUpToy('stack', 2, false, 50)
sim.step(0.016, 0.04)
console.log(sim.getBodies().filter(body => body.dragging).map(body => body.id))
```

Give the engine a single gesture owner. Reject competing presses without changing the original session. Pair press and release, capture only accepted pointers, and share an idempotent cancellation path for capture loss, cancellation, navigation and teardown. Propagate the same state to the body, motion, rain and React view. Keep keyboard activation and flick physics. Test interleaved pointers in both release orders, capture loss, unmatched docked release, navigation during drag and ordinary click, cancellation and flick. Assert no stale dragging, phantom navigation or double activation.

### A2 · High · Room readiness races focus

`src/features/world/useWorldLifecycle.ts` initializes settledRoom to the route before focus is committed. Direct links later run a same-side 70 ms timer. Previous room identity, camera completion, timers and focus move independently. The toolkit keyboard test previously failed intermittently when it trusted the settled class. Waiting for real heading focus stabilized the test but early user focus can still be overwritten.

Give each navigation one cancellable transition with an explicit destination. Focus and settling must belong to the latest transition. Do not steal focus from a person who already moved into the destination. Preserve outgoing slides, deep links, back and forward, home, same-side navigation, reduced motion and intentional timeout fallback. Test rapid A → B → home, direct load and early Tab. Keep the browser assertions against real keyboard behavior.

## B · Graphics ownership and fallback

### B1 · High · GPU allocation is only partially protected

`src/graphics/garden/GardenRenderer.ts` guards initial program creation. The real framebuffer and depth allocations happen later in resize, restore and `WaterPass.renderRain`. `src/graphics/gl/framebuffer.ts` throws on incomplete attachment. An exception can escape into the shared scheduler before its next frame is scheduled. The renderer can announce WebGL availability before a valid frame is visible. Loss and failed initialization have different cleanup paths.

Make one renderer-owned resource lifetime cover construction, lazy allocation, loss, restore and disposal. Enable the WebGL presentation only after a successful frame. On expected allocation failure, release owned resources once, restore readable HTML, stop repeated failing renders and keep unrelated frame tasks working. Do not swallow arbitrary programming errors. Exercise partial failure at depth allocation, an incomplete blur or rain target, context loss, successful and failed restore, and double dispose with fakes. Verify normal rendering, including the first visible frame.

### B2 · Medium · Obsolete GPU features still cost startup work

`src/graphics/gl/context.ts` probes floating-point attachments and publishes capabilities. The current renderer uses RGBA8 and depth. `PingPongTarget` is used by a test, and its write accessor is flagged by Fallow. Verify callers, retire the unused abstraction and probes together, and move relevant lifetime coverage to actual render targets. Preserve active shader and texture behavior.

## C · Room lifetime and content

### C1 · Medium · Inactive rooms perform active work

`RoomPortalLayer.tsx` renders all five rooms. Every project mounts `useCaseStudyRail.ts` with resize observers, window handlers and scroll callbacks even on Home. Each scroll frame recalculates section stops from the DOM. Inactivity only guards some callbacks. The rail, reveal hook and world use separate exit timers. Visible progress and a jump pin can also disagree after layout changes.

Keep the shell and outgoing visuals available for the slide. Own subscriptions and geometry in an active rail lifetime, cancel frames and pins on exit, and remeasure on activation, font/content resize, language or demo changes. Cache section stops between invalidations and use a single read then write on scroll. Preserve demo state on return and current scroll reset semantics. Test hidden rooms have no active rail listeners or observers, repeated entry does not multiply them, and jumps, scrolling, language and resizing track real sections.

### C2 · Medium · Room metadata has competing consumers

`src/domain/rooms.ts` defines metadata and content, but About and Stack import content independently while project rooms receive a definition. `RoomId`, `ProjectRoomId` and the ordered room tuple overlap. A broad record type cannot enforce identity between a registry key and its value. The demo lookup already provides an exhaustive check worth retaining.

Give the ordered identities and typed definitions a single source. Enforce keyed identity and exhaustive demo selection at compile time. Supply the typed content through RoomShell for all kinds, keeping common UI labels separate. Verify room order, both languages, next-project navigation, direct links and all five tiles. Keep domain free of view dependencies.

## D · Copy actions and UI state

### D1 · Medium · Clipboard work has three owners

`GithubCardTray.tsx` contains parallel target configurations and its own fallback action state machine. `useClipboardCopy.ts` adds error state the tray does not read. `GlassCopyAction.tsx` implements a second action lifecycle with different success lockout, unmount and reset behavior. Its error callback runs even when the operation is no longer current.

Separate the clipboard write and legacy fallback from a single interaction lifecycle used by both presentations. Keep the write synchronous with the user gesture, normalize outcomes once, and let only the current operation notify. Use one typed definition for each target's value and labels. Verify double press, rejection, fallback, retry, stale completion after unmount, exactly one announcement and toast per result, and focus restoration. Keep lazy notification loading, labels, timing and mobile positioning.

### D2 · Medium · Hover and keyboard focus compete for one preview

`StackRoom.tsx` writes mouse and keyboard intent to a single preview with a shared timer. Pointer leave can clear a keyboard preview and a pending hover can replace a newer focus. Escape and modal dismissal also interact with the global router.

Give the toolkit an explicit interaction model that cancels stale intent and distinguishes mouse, keyboard and modal ownership. Test Tab during a pending hover, mouse leave with keyboard focus, rapid gaps, Escape, touch, breakpoint changes and leaving the room. Preserve the approved geometry and motion.

## Integration and release checks

### E1 · Medium · Layout policy crosses module rules

Fallow traced a forbidden runtime import from `GardenRenderer.ts` to `engine/layout.ts` for the basin radius. The DOM consumes the same radius in `features/world/worldDom.ts`. App uses window width, the world measures the viewport, and basin text uses the inner canvas width against another literal 860. At a window width of 860 the inner basin is narrower than 860. Distinguish viewport mode from available text width.

Use one layout policy and supply the renderer's actual radius and compact mode as data. Keep text fitting based on the available basin size. Remove redundant pointer-coordinate plumbing left behind by the old cursor effect. Water consumes toys and dimensions. Drift still needs pointer presence, so keep that behavior in the engine. Test 859 and 860 px, rotation, responsive toast alignment, radius consistency and motion without a cursor trail. Preserve stable per-frame objects and avoid waking a sleeping scene on every irrelevant pointer move.

### E2 · Medium · Delivery can bypass its strongest checks

`.github/workflows/ci.yml` and `deploy.yml` independently run on main. Deployment rebuilds and can publish before the browser suite passes. The configured module rules are outside `pnpm check`. `README.md` describes an older workflow. The former toolkit's `CornerHardware` export, barrel and related styles are orphaned.

Remove confirmed obsolete code and selectors. Pin and run the existing module checks without suppressing violations. Unify verification so Pages publishes the same tested artifact only after the checks, including Chromium, succeed. Preserve pull-request validation without publish privileges, main and manual deployment, existing security checks and size limits. Document the real local checks, module ownership and release path. Verify the workflow statically and locally without triggering deployment.

## Implementation and verification

AGY should coordinate four parallel owners for A through D in this working tree, with separate test files or agreed ownership of edits. Reserve E, shared interfaces, scripts, CI and final integration for the coordinator. C owns the room registry and RoomShell. D owns the About and Stack views and copy actions. Integrate C's content inputs into D's views once both are ready. Resolve shared layout and frame contracts with A and B before integration. Keep unrelated changes intact. Do not reset the workspace, stage, commit, push or deploy.

Run targeted regressions first, then one integrated `pnpm check`, `pnpm test:e2e`, Fallow architecture and dead-code checks, and `git diff --check`. Compare entry and total bundle sizes. Verify the visual baseline on desktop and mobile in both languages and themes, with reduced motion and the graphics fallback. Report each finding's outcome with evidence and any unverified work.
