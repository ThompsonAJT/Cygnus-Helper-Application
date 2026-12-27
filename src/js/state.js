// Mutable runtime state shared between modules.
import { store } from './dom.js';

export const state = {
  th: +(store('ld_th') || 30), // alarm threshold, percent

  // capture
  stream: null,
  imgCap: null,
  video: null,
  worker: null,

  // detection
  hits: 0,
  lastSeen: 0,
  lastTick: 0,
  lastSig: null,
  prevSig: null,
  sameFor: 0,
  frozen: false,
  cur: null,

  // alarm
  alarming: false,
  acked: false,
};

export const hist = [];
