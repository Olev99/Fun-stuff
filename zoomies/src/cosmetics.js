import * as THREE from 'three';
import { PAINTS, paintById } from './career.js';
import { SEASON_HATS, SEASONS } from './seasons.js';
import { trackById } from './tracks.js';
import { MEDALS } from './medals.js';

// Things to win from the gumball machine: hats for your racer, colours for
// your boost flames, and the horn you honk when you pass someone.

export const RARITY = {
  common: { name: 'Common', weight: 60, refund: 40, color: '#9ee7ff' },
  rare: { name: 'Rare', weight: 28, refund: 80, color: '#7dff9a' },
  epic: { name: 'Epic', weight: 10, refund: 150, color: '#c77dff' },
  legendary: { name: 'Legendary', weight: 4, refund: 300, color: '#ffd23f' },
  // Real prizes (racers, rides, paint, parts, coins): rolled first, see prizes.js.
  jackpot: { name: 'Jackpot', weight: 0, refund: 0, color: '#ff5ad8' },
  // Legends League rank rewards (league.js): never in the machine, owned when the rank is reached.
  league: { name: 'Legend', weight: 0, refund: 0, color: '#ffd23f' },
  // Encore rewards (encore.js): never in the machine, won by the post-League goals.
  event: { name: 'Encore', weight: 0, refund: 0, color: '#ff9e3d' },
  // Seasonal hats (seasons.js): won with medals in their month, never in the machine.
  season: { name: 'Seasonal', weight: 0, refund: 0, color: '#ff9ec8' },
};

export const CAPSULE_PRICE = 600;

const cone = (r, h, n = 16) => new THREE.ConeGeometry(r, h, n);
const cyl = (r0, r1, h, n = 20) => new THREE.CylinderGeometry(r0, r1, h, n);
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const dome = (r) => new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const ring = (r, t, n = 24) => new THREE.TorusGeometry(r, t, 8, n);

// Hats are built sitting on the origin (the top of the head), facing +z.
export const HATS = [
  { id: 'nohat', name: 'No hat', rarity: 'common', icon: '🙂', build: null },
  {
    id: 'party', name: 'Party Hat', rarity: 'common', icon: '🥳',
    build: (B) => {
      B.add(cone(0.2, 0.46), '#ff5a8a', [0, 0.2, 0], [-0.12, 0, 0], 1, 'fabric');
      B.add(ring(0.13, 0.025, 16), '#ffd23f', [0, 0.1, -0.012], [Math.PI / 2 - 0.12, 0, 0], 1, 'fabric');
      B.add(ball(0.07), '#fff3a0', [0, 0.44, -0.05], [0, 0, 0], 1, 'fabric');
    },
  },
  {
    id: 'beanie', name: 'Cosy Beanie', rarity: 'common', icon: '🧶',
    build: (B) => {
      B.add(dome(0.4), '#36a9ff', [0, -0.12, 0], [0, 0, 0], [1, 0.95, 1], 'fabric');
      B.add(cyl(0.41, 0.41, 0.12), '#ffffff', [0, -0.08, 0], [0, 0, 0], 1, 'fabric');
      B.add(ball(0.11), '#ffffff', [0, 0.28, 0], [0, 0, 0], 1, 'fabric');
    },
  },
  {
    id: 'cap', name: 'Racing Cap', rarity: 'common', icon: '🧢',
    build: (B) => {
      B.add(dome(0.38), '#ff3d3d', [0, -0.1, 0], [0, 0, 0], [1, 0.85, 1], 'fabric');
      B.add(cyl(0.26, 0.26, 0.03), '#ff3d3d', [0, -0.08, 0.32], [0, 0, 0], [1, 1, 0.9], 'fabric');
      B.add(ball(0.05), '#ffffff', [0, 0.22, 0], [0, 0, 0], 1, 'fabric');
    },
  },
  {
    id: 'cone', name: 'Traffic Cone', rarity: 'common', icon: '🚧',
    build: (B) => {
      B.add(new THREE.BoxGeometry(0.5, 0.05, 0.5), '#ff7a1a', [0, -0.02, 0], [0, 0, 0], 1, 'plastic');
      B.add(cone(0.19, 0.55), '#ff7a1a', [0, 0.28, 0], [0, 0, 0], 1, 'plastic');
      B.add(cyl(0.12, 0.15, 0.1), '#ffffff', [0, 0.26, 0], [0, 0, 0], 1, 'plastic');
    },
  },
  {
    id: 'bow', name: 'Big Bow', rarity: 'common', icon: '🎀',
    build: (B) => {
      for (const s of [-1, 1]) B.add(ball(0.17), '#ff6fa8', [s * 0.17, 0.08, 0], [0, 0, s * 0.5], [1.2, 0.8, 0.45], 'fabric');
      B.add(ball(0.08), '#ff3d8a', [0, 0.08, 0.02], [0, 0, 0], 1, 'fabric');
    },
  },
  {
    id: 'cowboy', name: 'Cowboy Hat', rarity: 'rare', icon: '🤠',
    build: (B) => {
      B.add(cyl(0.58, 0.58, 0.04, 28), '#9a5b2a', [0, 0.02, 0], [0, 0, 0], [1, 1, 0.85], 'fabric');
      B.add(ring(0.52, 0.05, 28), '#9a5b2a', [0, 0.06, 0], [Math.PI / 2, 0, 0], [1, 0.85, 1], 'fabric');
      B.add(cyl(0.26, 0.3, 0.3), '#a8683a', [0, 0.18, 0], [0, 0, 0], [1, 1, 0.85], 'fabric');
      B.add(cyl(0.305, 0.305, 0.07), '#3a2418', [0, 0.08, 0], [0, 0, 0], [1, 1, 0.85], 'fabric');
    },
  },
  {
    id: 'chef', name: 'Chef Hat', rarity: 'rare', icon: '👨‍🍳',
    build: (B) => {
      B.add(cyl(0.3, 0.28, 0.3), '#ffffff', [0, 0.1, 0], [0, 0, 0], 1, 'fabric');
      for (const [x, z] of [[0, 0], [0.16, 0.06], [-0.16, 0.06], [0.08, -0.14], [-0.1, -0.12]]) B.add(ball(0.2), '#ffffff', [x, 0.34, z], [0, 0, 0], 1, 'fabric');
    },
  },
  {
    id: 'tophat', name: 'Top Hat', rarity: 'rare', icon: '🎩',
    build: (B) => {
      B.add(cyl(0.44, 0.44, 0.04, 28), '#1d1a22', [0, 0.02, 0], [0, 0, 0], 1, 'plastic');
      B.add(cyl(0.27, 0.27, 0.5, 24), '#1d1a22', [0, 0.27, 0], [0, 0, 0], 1, 'plastic');
      B.add(cyl(0.275, 0.275, 0.09, 24), '#e8303a', [0, 0.1, 0], [0, 0, 0], 1, 'fabric');
    },
  },
  {
    id: 'flowers', name: 'Flower Crown', rarity: 'rare', icon: '🌸',
    build: (B) => {
      B.add(ring(0.36, 0.035, 28), '#3fbf5a', [0, 0, 0], [Math.PI / 2, 0, 0], 1, 'fabric');
      const cols = ['#ff6fa8', '#ffd23f', '#ffffff', '#c77dff', '#ff8a3a', '#6fd8ff'];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        B.add(ball(0.09), cols[i % cols.length], [Math.sin(a) * 0.36, 0.04, Math.cos(a) * 0.36], [0, 0, 0], [1, 0.6, 1], 'fabric');
        B.add(ball(0.035), '#ffd23f', [Math.sin(a) * 0.38, 0.08, Math.cos(a) * 0.38], [0, 0, 0], 1, 'fabric');
      }
    },
  },
  {
    id: 'bunny', name: 'Bunny Ears', rarity: 'rare', icon: '🐰',
    build: (B) => {
      B.add(ring(0.34, 0.03, 24), '#ff6fa8', [0, -0.02, 0], [0, 0, 0], [1, 1, 1], 'plastic');
      for (const s of [-1, 1]) {
        B.add(new THREE.CapsuleGeometry(0.08, 0.42, 4, 10), '#ffffff', [s * 0.14, 0.3, -0.02], [0, 0, -s * 0.18], [1, 1, 0.55], 'fabric');
        B.add(new THREE.CapsuleGeometry(0.04, 0.34, 4, 8), '#ffb3d1', [s * 0.14, 0.3, 0.02], [0, 0, -s * 0.18], [1, 1, 0.4], 'fabric');
      }
    },
  },
  {
    id: 'viking', name: 'Viking Helmet', rarity: 'epic', icon: '🪓',
    build: (B) => {
      B.add(dome(0.42), '#aab6c8', [0, -0.14, 0], [0, 0, 0], 1, 'metal');
      B.add(cyl(0.43, 0.43, 0.08), '#ffd23f', [0, -0.1, 0], [0, 0, 0], 1, 'metal');
      B.add(cyl(0.04, 0.04, 0.84), '#ffd23f', [0, 0.1, 0], [Math.PI / 2, 0, 0], [1, 1, 0.9], 'metal');
      for (const s of [-1, 1]) {
        B.add(cone(0.09, 0.34, 12), '#fff3dc', [s * 0.44, 0.1, 0], [0, 0, -s * 1.0], 1, 'gloss');
        B.add(cone(0.07, 0.22, 12), '#fff3dc', [s * 0.56, 0.3, 0], [0, 0, -s * 0.2], 1, 'gloss');
      }
    },
  },
  {
    id: 'witch', name: 'Witch Hat', rarity: 'epic', icon: '🧙',
    build: (B) => {
      B.add(cyl(0.56, 0.56, 0.035, 28), '#3a2a5a', [0, 0.02, 0], [0, 0, 0], 1, 'fabric');
      B.add(cyl(0.18, 0.3, 0.36), '#3a2a5a', [0, 0.2, 0], [0, 0, 0], 1, 'fabric');
      B.add(cone(0.18, 0.4), '#3a2a5a', [0, 0.52, -0.08], [-0.45, 0, 0], 1, 'fabric');
      B.add(cyl(0.305, 0.305, 0.07), '#8f5cff', [0, 0.06, 0], [0, 0, 0], 1, 'fabric');
      B.add(new THREE.BoxGeometry(0.12, 0.1, 0.03), '#ffd23f', [0, 0.06, 0.3], [0, 0, 0], 1, 'metal');
    },
  },
  {
    id: 'propeller', name: 'Propeller Cap', rarity: 'epic', icon: '🚁',
    build: (B) => {
      const cols = ['#ff3d3d', '#ffd23f', '#36a9ff', '#35b85c'];
      for (let i = 0; i < 4; i++) B.add(new THREE.SphereGeometry(0.38, 8, 8, (i * Math.PI) / 2, Math.PI / 2, 0, Math.PI / 2), cols[i], [0, -0.1, 0], [0, 0, 0], [1, 0.8, 1], 'plastic');
      B.add(cyl(0.025, 0.025, 0.22, 8), '#e6e9ef', [0, 0.28, 0], [0, 0, 0], 1, 'metal');
      B.add(new THREE.BoxGeometry(0.62, 0.02, 0.09), '#ff3d3d', [0, 0.39, 0], [0, 0.4, 0.12], 1, 'plastic');
      B.add(new THREE.BoxGeometry(0.62, 0.02, 0.09), '#36a9ff', [0, 0.39, 0], [0, 0.4 + Math.PI / 2, -0.12], 1, 'plastic');
      B.add(ball(0.04), '#ffd23f', [0, 0.4, 0], [0, 0, 0], 1, 'metal');
    },
  },
  {
    id: 'pirate', name: 'Pirate Hat', rarity: 'epic', icon: '🏴‍☠️',
    build: (B) => {
      B.add(dome(0.34), '#1d1a22', [0, -0.08, 0], [0, 0, 0], [1, 0.8, 1], 'fabric');
      B.add(new THREE.CylinderGeometry(0.55, 0.55, 0.26, 3), '#1d1a22', [0, 0.12, 0], [0, Math.PI, 0], [1, 1, 0.8], 'fabric');
      B.add(ball(0.08), '#ffffff', [0, 0.16, 0.3], [0, 0, 0], [1, 1, 0.5], 'fabric');
      B.add(new THREE.BoxGeometry(0.2, 0.03, 0.02), '#ffffff', [0, 0.08, 0.32], [0, 0, 0.6], 1, 'fabric');
      B.add(new THREE.BoxGeometry(0.2, 0.03, 0.02), '#ffffff', [0, 0.08, 0.32], [0, 0, -0.6], 1, 'fabric');
      B.add(ring(0.47, 0.02, 3), '#ffd23f', [0, 0.25, 0], [Math.PI / 2, 0, Math.PI / 2], [1, 0.8, 1], 'metal');
    },
  },
  {
    id: 'halo', name: 'Halo', rarity: 'epic', icon: '😇',
    build: (B) => {
      B.add(ring(0.3, 0.045, 32), '#fff3a0', [0, 0.28, 0], [Math.PI / 2, 0, 0], 1, 'glowHot');
    },
  },
  {
    id: 'crown', name: 'Golden Crown', rarity: 'legendary', icon: '👑',
    build: (B) => {
      B.add(cyl(0.3, 0.27, 0.2, 24), '#ffd23f', [0, 0.06, 0], [0, 0, 0], 1, 'metal');
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        B.add(cone(0.07, 0.2, 8), '#ffd23f', [Math.sin(a) * 0.28, 0.25, Math.cos(a) * 0.28], [0, 0, 0], 1, 'metal');
        B.add(ball(0.04), '#fff3a0', [Math.sin(a) * 0.28, 0.36, Math.cos(a) * 0.28], [0, 0, 0], 1, 'metal');
      }
      const gems = ['#ff3d6a', '#36a9ff', '#35b85c', '#c77dff'];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        B.add(ball(0.05), gems[i], [Math.sin(a) * 0.3, 0.07, Math.cos(a) * 0.3], [0, 0, 0], [1, 1, 0.5], 'gloss');
      }
    },
  },
  {
    id: 'unicorn', name: 'Unicorn Horn', rarity: 'legendary', icon: '🦄',
    build: (B) => {
      B.add(ring(0.34, 0.03, 24), '#ffffff', [0, -0.02, 0], [0, 0, 0], 1, 'plastic');
      const cols = ['#ff5a5f', '#ffd23f', '#19e3b1', '#36a9ff', '#c77dff'];
      for (let i = 0; i < 5; i++) B.add(cyl(0.1 - i * 0.018, 0.12 - i * 0.018, 0.1, 12), cols[i], [0, 0.05 + i * 0.09, 0.2], [0.35, 0, 0], 1, 'glow');
      B.add(cone(0.035, 0.12, 10), '#ffffff', [0, 0.52, 0.34], [0.35, 0, 0], 1, 'glowHot');
      for (const s of [-1, 1]) B.add(cone(0.08, 0.16, 6), '#ffffff', [s * 0.3, 0.08, -0.05], [0, 0, -s * 0.5], 1, 'fabric');
    },
  },
  // Legends League rewards (rank in `rank`)
  {
    id: 'lg_laurel', name: 'Champion\'s Laurel', rarity: 'league', rank: 2, icon: '🌿',
    build: (B) => {
      B.add(ring(0.36, 0.03, 28), '#d9a520', [0, 0, 0], [Math.PI / 2, 0, 0], 1, 'metal');
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        if (Math.cos(a) > 0.85) continue; // open at the back like a wreath
        B.add(ball(0.09), i % 2 ? '#3fbf5a' : '#8fe06a', [Math.sin(a) * 0.37, 0.03, Math.cos(a) * 0.37], [0, a, 0], [0.6, 0.35, 1.4], 'fabric');
      }
    },
  },
  {
    id: 'lg_checker', name: 'Checkered Topper', rarity: 'league', rank: 6, icon: '🏁',
    build: (B) => {
      B.add(cyl(0.4, 0.4, 0.04, 28), '#1d1a22', [0, 0.02, 0], [0, 0, 0], 1, 'plastic');
      B.add(cyl(0.26, 0.26, 0.42, 24), '#f4f1ea', [0, 0.25, 0], [0, 0, 0], 1, 'plastic');
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        B.add(new THREE.BoxGeometry(0.16, 0.14, 0.05), '#1d1a22', [Math.sin(a) * 0.26, 0.2 + (i % 2) * 0.14, Math.cos(a) * 0.26], [0, a, 0], 1, 'plastic');
      }
      B.add(cyl(0.23, 0.26, 0.04, 24), '#ff3d3d', [0, 0.47, 0], [0, 0, 0], 1, 'plastic');
    },
  },
  {
    id: 'lg_crest', name: 'Legend\'s Crest', rarity: 'league', rank: 10, icon: '🌟',
    build: (B) => {
      B.add(cyl(0.33, 0.3, 0.14, 24), '#ffd23f', [0, 0.04, 0], [0, 0, 0], 1, 'metal');
      for (const s of [-1, 0, 1]) B.add(cone(0.08, s ? 0.24 : 0.34, 4), '#fff3a0', [s * 0.17, s ? 0.21 : 0.26, s ? 0.2 : 0.26], [0.15, 0, -s * 0.35], 1, 'metal');
      B.add(ball(0.07), '#ff3d6a', [0, 0.06, 0.3], [0, 0, 0], [1, 1, 0.6], 'gloss');
      for (const s of [-1, 1]) B.add(new THREE.BoxGeometry(0.34, 0.07, 0.03), '#fff3a0', [s * 0.36, 0.14, -0.06], [0, s * 0.35, -s * 0.5], 1, 'glow');
    },
  },
  // Encore reward (encore.js): finish the Zoomie Gauntlet within par. `how` tells a locked slot how to get it.
  {
    id: 'en_gauntlet', name: 'Gauntlet Helm', rarity: 'event', icon: '🔥', how: 'Finish the Zoomie Gauntlet within its par time (Career, Encore)',
    build: (B) => {
      B.add(dome(0.38), '#c0202a', [0, -0.1, 0], [0, 0, 0], [1, 0.92, 1], 'plastic');
      B.add(new THREE.BoxGeometry(0.5, 0.09, 0.07), '#1d1a22', [0, 0.02, 0.34], [0, 0, 0], 1, 'plastic');
      B.add(cone(0.1, 0.42, 6), '#ff9e3d', [0, 0.32, -0.08], [-0.25, 0, 0], [0.5, 1, 1.4], 'glowHot');
      B.add(cone(0.07, 0.3, 6), '#ffd23f', [0, 0.28, -0.12], [-0.35, 0, 0], [0.5, 1, 1.2], 'glow');
      B.add(ring(0.38, 0.025, 24), '#ffd23f', [0, -0.02, 0], [Math.PI / 2, 0, 0], 1, 'metal');
    },
  },
];

// Seasonal hats (seasons.js): the data names a shape and two colours, these build them.
export const SEASON_SHAPES = {
  beanie: (B, a, b) => {
    B.add(dome(0.4), a, [0, -0.12, 0], [0, 0, 0], [1, 0.95, 1], 'fabric');
    B.add(cyl(0.41, 0.41, 0.12), b, [0, -0.08, 0], [0, 0, 0], 1, 'fabric');
    B.add(ball(0.11), b, [0, 0.28, 0], [0, 0, 0], 1, 'fabric');
  },
  crown: (B, a, b) => {
    B.add(cyl(0.3, 0.27, 0.2, 24), a, [0, 0.06, 0], [0, 0, 0], 1, 'metal');
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2;
      B.add(cone(0.075, 0.22, 8), a, [Math.sin(t) * 0.28, 0.26, Math.cos(t) * 0.28], [0, 0, 0], 1, 'metal');
      B.add(ball(0.04), b, [Math.sin(t) * 0.28, 0.38, Math.cos(t) * 0.28], [0, 0, 0], 1, 'gloss');
    }
  },
  wreath: (B, a, b) => {
    B.add(ring(0.36, 0.03, 28), b, [0, 0, 0], [Math.PI / 2, 0, 0], 1, 'fabric');
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * Math.PI * 2;
      if (Math.cos(t) > 0.85) continue; // open at the back
      B.add(ball(0.09), i % 2 ? a : b, [Math.sin(t) * 0.37, 0.03, Math.cos(t) * 0.37], [0, t, 0], [0.8, 0.6, 0.8], 'fabric');
    }
  },
  topper: (B, a, b) => {
    B.add(cyl(0.42, 0.42, 0.04, 28), a, [0, 0.02, 0], [0, 0, 0], 1, 'fabric');
    B.add(cyl(0.26, 0.26, 0.4, 24), a, [0, 0.24, 0], [0, 0, 0], 1, 'fabric');
    B.add(cyl(0.265, 0.265, 0.08, 24), b, [0, 0.12, 0], [0, 0, 0], 1, 'fabric');
  },
  witch: (B, a, b) => {
    B.add(cyl(0.5, 0.5, 0.04, 28), a, [0, 0.02, 0], [0, 0, 0], 1, 'fabric');
    B.add(cone(0.28, 0.7, 20), a, [0, 0.38, 0], [-0.12, 0, 0], 1, 'fabric');
    B.add(cyl(0.285, 0.285, 0.09, 20), b, [0, 0.1, 0], [0, 0, 0], 1, 'fabric');
  },
  bow: (B, a, b) => {
    for (const s of [-1, 1]) B.add(ball(0.17), a, [s * 0.17, 0.08, 0], [0, 0, s * 0.5], [1.2, 0.8, 0.45], 'fabric');
    B.add(ball(0.08), b, [0, 0.08, 0.02], [0, 0, 0], 1, 'fabric');
  },
  brim: (B, a, b) => {
    B.add(cyl(0.56, 0.56, 0.04, 28), a, [0, 0.02, 0], [0, 0, 0], [1, 1, 0.9], 'fabric');
    B.add(dome(0.3), a, [0, 0.02, 0], [0, 0, 0], [1, 0.85, 1], 'fabric');
    B.add(cyl(0.305, 0.305, 0.07), b, [0, 0.08, 0], [0, 0, 0], 1, 'fabric');
  },
  horns: (B, a, b) => {
    B.add(ring(0.34, 0.025, 24), b, [0, -0.02, 0], [Math.PI / 2, 0, 0], 1, 'plastic');
    for (const s of [-1, 1]) {
      B.add(cone(0.08, 0.34, 8), a, [s * 0.25, 0.2, 0.02], [0, 0, -s * 0.4], 1, 'plastic');
      B.add(ball(0.05), b, [s * 0.34, 0.37, 0.02], [0, 0, 0], 1, 'glow');
    }
  },
};
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
for (const h of SEASON_HATS) {
  const s = SEASONS[h.season];
  HATS.push({
    id: h.id, name: h.name, rarity: 'season', season: h.season, icon: h.icon,
    how: `${MEDALS[h.tier - 1].name} medal or better in a Time Trial on ${s.tracks.map((id) => trackById(id).name).join(', ')} in ${MONTH[h.season]}`,
    build: (B) => SEASON_SHAPES[h.shape](B, h.c1, h.c2),
  });
}

// Boost flame colours, and the sparkles left behind while boosting.
export const TRAILS = [
  { id: 'classic', name: 'Classic Flames', rarity: 'common', icon: '🔥', cols: ['#fff3a0', '#ffb020', '#ff6a1f'] },
  { id: 'frost', name: 'Frost Jet', rarity: 'common', icon: '❄️', cols: ['#e8fbff', '#7fd8ff', '#2f7bff'], spark: '#bff3ff' },
  { id: 'toxic', name: 'Toxic Fumes', rarity: 'common', icon: '🧪', cols: ['#eaffb0', '#9dff3a', '#2fcf4f'], spark: '#caff6a' },
  { id: 'sakura', name: 'Sakura Puff', rarity: 'common', icon: '🌸', cols: ['#fff0f6', '#ffb3d1', '#ff6fa8'], spark: '#ffd0e4' },
  { id: 'plasma', name: 'Plasma', rarity: 'rare', icon: '🟣', cols: ['#f3e0ff', '#c77dff', '#7a3cff'], spark: '#d9a8ff' },
  { id: 'gold', name: 'Gold Rush', rarity: 'rare', icon: '🪙', cols: ['#fffbe0', '#ffd23f', '#ffb020'], spark: '#ffe680' },
  { id: 'neon', name: 'Neon Nights', rarity: 'rare', icon: '💡', cols: ['#e0fffd', '#39f5ff', '#ff3dc8'], spark: '#ff8ae0' },
  { id: 'inferno', name: 'Inferno', rarity: 'epic', icon: '🌋', cols: ['#ffffff', '#ff3d3d', '#b01010', '#ffb020'], spark: '#ff5a1a', big: 1.35 },
  { id: 'galaxy', name: 'Galaxy', rarity: 'epic', icon: '🌌', cols: ['#ffffff', '#8f5cff', '#36a9ff', '#ff5ad8'], spark: '#ffffff' },
  { id: 'rainbow', name: 'Prism Streak', rarity: 'legendary', icon: '🌈', cols: ['#ff5a5f', '#ffd23f', '#19e3b1', '#36a9ff', '#c77dff'], spark: 'rainbow', big: 1.25 },
  { id: 'lg_flare', name: 'Comeback Flare', rarity: 'league', rank: 4, icon: '💫', cols: ['#ffffff', '#7dffe0', '#1fcfae', '#1a8fff'], spark: '#9dfff0' },
  { id: 'lg_aurora', name: 'Legend Aurora', rarity: 'league', rank: 8, icon: '🌠', cols: ['#ffffff', '#ffd23f', '#ff5ad8', '#7a3cff'], spark: '#ffe680', big: 1.3 },
];

// Honked when you overtake someone and when you cross the line.
export const HORNS = [
  { id: 'beep', name: 'Beep Beep', rarity: 'common', icon: '📢' },
  { id: 'duck', name: 'Rubber Duck', rarity: 'common', icon: '🦆' },
  { id: 'clown', name: 'Clown Honk', rarity: 'common', icon: '🤡' },
  { id: 'kazoo', name: 'Kazoo', rarity: 'common', icon: '🎶' },
  { id: 'meow', name: 'Meow', rarity: 'rare', icon: '🐱' },
  { id: 'laser', name: 'Laser Zap', rarity: 'rare', icon: '⚡' },
  { id: 'train', name: 'Choo Choo', rarity: 'rare', icon: '🚂' },
  { id: 'airhorn', name: 'Air Horn', rarity: 'epic', icon: '📯' },
  { id: 'fanfare', name: 'Fanfare', rarity: 'epic', icon: '🎺' },
  { id: 'dino', name: 'Dino Roar', rarity: 'legendary', icon: '🦖' },
  { id: 'lg_gong', name: 'Victory Gong', rarity: 'league', rank: 2, icon: '🔔' },
  { id: 'lg_stadium', name: 'Stadium Roar', rarity: 'league', rank: 6, icon: '🏟️' },
];

export const KINDS = [
  { id: 'hat', name: 'Hats', list: HATS, slot: 'hat', def: 'nohat' },
  { id: 'trail', name: 'Trails', list: TRAILS, slot: 'trail', def: 'classic' },
  { id: 'horn', name: 'Horns', list: HORNS, slot: 'horn', def: 'beep' },
];

const ALL = KINDS.flatMap((k) => k.list.map((it) => ({ ...it, kind: k.id })));
// The gumball machine and its collection count leave the League, Encore and seasonal rewards out.
const GUM = ALL.filter((it) => !['league', 'event', 'season'].includes(it.rarity));

export const hatById = (id) => HATS.find((h) => h.id === id) || HATS[0];
export const trailById = (id) => TRAILS.find((t) => t.id === id) || TRAILS[0];
export const hornById = (id) => HORNS.find((h) => h.id === id) || HORNS[0];
export const cosmeticById = (id) => ALL.find((it) => it.id === id) || null;

// Everything the player starts with.
export const STARTER = ['nohat', 'classic', 'beep'];

// Where a hat sits on each racer's head (driver model space).
const ANCHOR = {
  mochi: [2.04, -0.24, 1], pip: [2.08, -0.22, 1], bruno: [2.1, -0.22, 1.08], rexi: [1.98, -0.28, 0.95],
  volt: [1.95, -0.22, 1.05], ember: [2.04, -0.24, 1], zorp: [2.2, -0.22, 1.05], hopper: [2.03, -0.26, 1.08],
  yuzu: [2.04, -0.26, 1.02], lulu: [2.0, -0.22, 1.1], bao: [2.08, -0.22, 1.06], hoot: [2.06, -0.22, 1.04],
  bandit: [2.04, -0.22, 1], fizz: [2.04, -0.22, 1], ollie: [2.32, -0.28, 1.1], gus: [2.12, -0.22, 1.1],
  gloop: [1.88, -0.24, 1], nimbus: [2.06, -0.26, 1.05], pebble: [2.08, -0.24, 1.1], boris: [2.14, -0.24, 1.15],
};

// Add a hat to a racer's driver model.
export function addHat(B, ch, hatId) {
  const hat = hatById(hatId);
  if (!hat.build) return;
  const [y, z, s] = ANCHOR[ch.id] || [2.05, -0.22, 1];
  const H = { parts: [], mat: B.mat, add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, mat = null) {
    // Scale and move the hat part onto the head.
    const sc = Array.isArray(scale) ? scale.map((v) => v * s) : scale * s;
    B.add(geo, color, [pos[0] * s, y + pos[1] * s, z + pos[2] * s], rot, sc, mat);
    return this;
  } };
  hat.build(H);
}

// Validate a look sent by another phone.
export function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  return { hat: hatById(l.hat).id, trail: trailById(l.trail).id, horn: hornById(l.horn).id, body: l.body === 'bike' ? 'bike' : 'classic', paint: PAINTS.some((p) => p.id === l.paint) ? l.paint : 'stock' };
}

export function lookOf(c) {
  return { hat: hatById(c.hat).id, trail: trailById(c.trail).id, horn: hornById(c.horn).id, paint: paintById(c.paint).id };
}

// The paint colour a look carries (null = the racer's own colours).
export const lookPaint = (l) => (l && l.paint ? paintById(l.paint).color : null);

export function owns(c, id) {
  return STARTER.includes(id) || (c.cos || []).includes(id);
}

export function ownedCount(c) {
  return GUM.filter((it) => !STARTER.includes(it.id) && owns(c, it.id)).length;
}

export const COSMETIC_TOTAL = GUM.length - STARTER.length;
// A seasonal hat is listed once won, or while its month is on. Everything else is always listed.
export const seasonHatShown = (c, it, now = new Date()) => it.season === undefined || owns(c, it.id) || it.season === now.getUTCMonth();
export const LEAGUE_COSMETICS = ALL.filter((it) => it.rarity === 'league');

// One turn of the gumball machine. Costs a free capsule if you have one,
// otherwise CAPSULE_PRICE coins. Duplicates pay back coins on paid turns only. `jackpot` may
// return a real prize instead of a cosmetic (see prizes.js).
export const PITY_SPINS = 40;
export function spinGumball(c, rnd = Math.random, jackpot = null) {
  const free = (c.freeCaps || 0) > 0;
  if (!free && c.coins < CAPSULE_PRICE) return null;
  if (free) c.freeCaps--;
  else c.coins -= CAPSULE_PRICE;
  c.stats = c.stats || {};
  const jp = jackpot && jackpot(c, rnd, free);
  if (jp) {
    c.stats.capsules = (c.stats.capsules || 0) + 1;
    c.stats.jackpots = (c.stats.jackpots || 0) + 1;
    return { item: jp, dup: false, refund: 0, free, jackpot: true };
  }
  const pool = GUM.filter((it) => !STARTER.includes(it.id));
  const tiers = Object.entries(RARITY).filter(([, v]) => v.weight > 0);
  let r = rnd() * tiers.reduce((a, [, v]) => a + v.weight, 0);
  let rarity = 'common';
  for (const [k, v] of tiers) {
    if ((r -= v.weight) < 0) { rarity = k; break; }
  }
  // Pity: 40 paid spins without a legendary guarantee a new one (while any is left).
  if ((c.pity || 0) >= PITY_SPINS && pool.some((it) => it.rarity === 'legendary' && !owns(c, it.id))) rarity = 'legendary';
  // Always prefer something new within the rolled rarity; duplicates only once the tier is complete.
  const tier = pool.filter((it) => it.rarity === rarity);
  const fresh = tier.filter((it) => !owns(c, it.id));
  const list = fresh.length ? fresh : tier;
  const item = list[Math.floor(rnd() * list.length)];
  const dup = owns(c, item.id);
  let refund = 0;
  if (!free) c.pity = item.rarity === 'legendary' ? 0 : (c.pity || 0) + 1;
  if (dup && !free) { // free capsules never mint coins
    refund = RARITY[item.rarity].refund;
    c.coins += refund;
  } else if (!dup) {
    c.cos = c.cos || [];
    c.cos.push(item.id);
  }
  c.stats = c.stats || {};
  c.stats.capsules = (c.stats.capsules || 0) + 1;
  return { item, dup, refund, free };
}
