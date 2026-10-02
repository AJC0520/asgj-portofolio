// Agents in Asgard: one object per agent.
// Every moment of an agent's day is one of three things, checked in this order:
//   1. An errand (`schedule`): at `time` it walks to the destination and does the `action` there for `duration`
//      minutes (default ERRAND_MINUTES in ./world.ts).
//   2. Work (`work`): during its working hours it walks to that building and goes inside, out of sight. The
//      building's menu then shows it working there, with the shift's `task`; outside those hours it says it's elsewhere.
//   3. Free time: it strolls around home (`spawn`, or `wander.around`), resting now and then.
// `spawn` is a building id (its door) or { x, y }. Times are 24-hour 'HH:MM'; everything repeats daily.
//
// Example:
//   {
//     id: 'agent-a',
//     name: 'Agent A',
//     role: 'Collects news from around town',
//     spawn: 'agent-a-house',
//     sprite: CHARACTERS.ranger,
//     work: {
//       at: 'mayors-house',
//       hours: [
//         { from: '09:00', to: '12:00', task: "Summarising this morning's reports" },
//         { from: '13:00', to: '17:00', task: 'Writing the daily digest' },
//       ],
//     },
//     schedule: [
//       { time: '07:45', destination: 'mayors-house', action: 'report', duration: 15 },
//       { time: '12:00', destinationX: 200, destinationY: 300, via: [{ x: 200, y: 180 }], action: 'lunch', duration: 60 },
//     ],
//     wander: { radius: 120 }, // optional: how far it strolls in free time
//   },

import type { Agent } from '../types';
import { CHARACTERS } from './assets';

export const AGENTS: Agent[] = [
       {
     id: 'mayor',
     name: 'Mayor',
     role: 'Collects news from around town and updates Asgeir',
     spawn: 'mayors-house',
     work: { at: 'mayors-house', hours: [{ from: '07:45', to: '08:15', task: 'Drafting a mail to Asgeir' }]},
     sprite: CHARACTERS.merchant,
     schedule: [
       { time: '07:45', destination: 'mayors-house', action: 'report' },
       { time: '09:00', destinationX: 200, destinationY: 300, via: [{ x: 200, y: 180 }], action: 'patrol' },
       { time: '17:00', destination: 'agent-a-house', action: 'rest' },
     ],
   },
];
