# Case study: Morumbi360

[Português](case-study.md)

## The problem

Fans buying a ticket for São Paulo's Morumbi stadium pick a sector by name and price. They cannot tell beforehand what they will see, whether the sun will be in their eyes at 4 pm, or whether a dugout hides the touchline.

Stadium viewers already exist, but they depend on the ticket operator and rarely say where their measurements come from. Morumbi360 starts from public data and shows the source and margin behind every number.

## The data

There is no public floor plan. The model combines three kinds of source:

- **São Paulo's 2020 LiDAR survey:** terrain, the profiles of the ground and upper tiers, the moat, dugouts, screens, floodlight trusses, 1,467 buildings and 2,380 trees.
- **OpenStreetMap:** the outline of the stadium, the pitch, the running track and the streets.
- **Documents and press reports:** capacities, sector names and tribunes.

The middle tier sits under the upper one, out of reach for a survey flown overhead. Its profile is an estimate with a ±2.5 m margin, and the app says so.

## The decisions that mattered most

**The engine cannot draw.** Geometry, visibility, sun and recommendation live in a TypeScript package with no three.js. That makes the calculations easy to property-test and to run in a worker, and it makes a new stadium a matter of data.

**The number and the picture share one geometry.** The visible share of the pitch comes from rays cast from the eye to a grid of points on the grass, against the same mesh that feeds the 3D scene.

**One licence per data file.** The terms of OpenStreetMap (ODbL) and GeoSampa (CC BY-SA) do not mix well, so the data stays in separate files that only meet in the browser's memory.

## What went wrong

Almost all of these mistakes got past green tests. Most surfaced by looking at the screen, or by distrusting a number that was too good.

| Mistake | How it surfaced | Fix |
|---|---|---|
| The whole stadium was mirrored | In an aerial photo, the club's pools were on the other side | Axis conversion in one place, with a regression test |
| The app claimed "100% visible" behind a dugout | Dugouts were drawn but left out of the calculation | They now count: on the ground tier they hide 6 percentage points on average and 31 in the worst seat |
| A decorative flag covered the pitch while the panel said 100% | A screenshot of the seat view | The flag moved to the last row |
| The uncertainty band ran from 0% to 100% for good seats | The number made no sense next to the picture | The test moved one tier and left the LED ring hanging in front of the viewer. The bowl now moves as one |
| When comparing two seats, column A never loaded | A screenshot of the panel | One calculation cancelled the other. Each seat now has its own queue |
| On slow machines, the invalid-link notice vanished before anyone could read it | The first CI run, with no graphics card, timed out | The notice only counts time when the screen is responding, and crowd motion stops when it gets too heavy |

The practical lesson: an automated test confirms what someone already thought to ask. Here, looking at the picture next to the number found more defects.

## What is still unknown

- The computed view has never been checked against calibrated photos of the stadium. Until then, no value is classed as `VERIFIED`.
- Sector boundaries are estimates, and there is no public seat numbering.
- Performance on real phones has not been measured, and nobody outside the project has tested its usability.

## Where to look in the code

- [Visibility](../packages/stadium-core/src/analysis/) and [obstructions](../packages/stadium-core/src/geometry/occluders.ts)
- [3D scene](../apps/web/src/engine/) and [analysis worker](../apps/web/src/workers/analysis.worker.ts)
- [LiDAR extraction](../tools/venue-build/lidar/)
- [Fidelity matrix](research/fidelity-matrix.md) and [decision log](decisions/adr-log.md), both in Portuguese
