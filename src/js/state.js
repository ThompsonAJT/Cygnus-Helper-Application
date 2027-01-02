// Mutable runtime state shared between modules.
import { store } from './dom.js';

export const state = {
  th: +(store('ld_th2') || 50), // alarm threshold, percent (ld_th2: layout-based score)

  // capture
  stream: null,
  imgCap: null,
  video: null,
  worker: null,

  // detection
  hits: 0,
  lastSeen: 0,
  lastSig: null,
  prevSig: null,
  sameFor: 0,
  frozen: false,
  box: null, // where the best popup match is, in preview fractions
  boxScore: 0,

  // which watchers are switched on (each remembers its setting)
  ldOn: store('ld_on_ld') !== '0',
  buffOn: store('ld_on_buff') !== '0',

  // buff watcher
  buffLearning: false, // waiting for the player to click a buff icon in the preview

  // alarm
  alarming: false,
  acked: false,
};
