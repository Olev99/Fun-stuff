import * as THREE from 'three';
import { CHARACTERS, STORY_CHARS } from './characters.js';
import { kartGeometry, wheelGeometry, WHEELS, bodyById } from './karts.js';
import { GeoBuilder, pbrMat } from './util.js';
import { studioEnvironment } from './env.js';

const BG_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;
const BG_FRAG = /* glsl */ `
uniform vec3 a; uniform vec3 b; uniform vec3 c;
varying vec2 vUv;
void main() {
  float r = length((vUv - vec2(0.28, 0.45)) * vec2(1.6, 1.0));
  vec3 col = mix(a, b, smoothstep(0.0, 0.9, r));
  col = mix(col, c, smoothstep(0.55, 1.0, vUv.y) * 0.5);
  // diagonal speed stripes
  float st = step(0.5, fract((vUv.x * 1.6 + vUv.y) * 7.0));
  col *= 1.0 - st * 0.05;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// The garage turntable used on the character screen, plus portrait renders.
export class Showroom {
  constructor(app) {
    this.app = app;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    this.camera.position.set(0, 3.2, 11.8);
    this.camera.lookAt(0, 0.8, 0);
    this.bgMat = new THREE.ShaderMaterial({
      vertexShader: BG_VERT, fragmentShader: BG_FRAG, depthWrite: false,
      uniforms: { a: { value: new THREE.Color('#ff7eb0') }, b: { value: new THREE.Color('#2c2352') }, c: { value: new THREE.Color('#1d1537') } },
    });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bgMat);
    bg.frustumCulled = false;
    bg.renderOrder = -1;
    this.scene.add(bg);
    this.envRT = studioEnvironment(app.renderer);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.9;
    const sun = new THREE.DirectionalLight('#fff4e8', 2.6);
    sun.position.set(3, 6, 5);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight('#9fe8ff', 2.2);
    rim.position.set(-4, 3, -5);
    this.scene.add(rim);
    // Soft grade with plenty of bloom on the kart lights.
    this.grade = { exposure: 1.05, bloom: 0.8, threshold: 1.1, saturation: 1.1, contrast: 0.1, vignette: 0.55 };

    // Podium
    const B = new GeoBuilder('paint');
    B.add(new THREE.CylinderGeometry(2.7, 2.9, 0.5, 64), '#1d1537', [0, -0.25, 0]);
    B.add(new THREE.CylinderGeometry(2.55, 2.55, 0.06, 64), '#ffd23f', [0, 0.02, 0], [0, 0, 0], 1, 'glow');
    B.add(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 64), '#3d3270', [0, 0.04, 0], [0, 0, 0], 1, [0.18, 0.2, 0]);
    this.podium = new THREE.Mesh(B.build(), pbrMat());
    this.scene.add(this.podium);

    this.turn = new THREE.Group();
    this.scene.add(this.turn);
    this.mat = pbrMat({ physical: true });
    this.chassis = new THREE.Mesh(undefined, this.mat);
    this.driver = new THREE.Mesh(undefined, this.mat);
    this.turn.add(this.chassis, this.driver);
    this.wheelMat = pbrMat();
    this.wheels = WHEELS.map((w) => {
      const m = new THREE.Mesh(wheelGeometry(), this.wheelMat);
      m.position.set(w.x, w.y, w.z);
      m.scale.set(w.w, w.r, w.r);
      if (w.front) m.rotation.y = -0.3;
      this.turn.add(m);
      return m;
    });
    this.bounce = 0;
    this.angle = -0.6;
    this.time = 0;
    this.offsetX = 0.22;
    this.setChar(CHARACTERS[0]);
  }

  // loadout: { body, paint } for career karts; defaults to the classic kart.
  setChar(ch, loadout = null) {
    const body = bodyById(loadout && loadout.body);
    // Your gumball hat, unless the caller says otherwise.
    const hat = loadout && 'hat' in loadout ? loadout.hat : this.app.career && this.app.career.hat;
    const g = kartGeometry(ch, { body: body.id, paint: loadout && loadout.paint, hat });
    this.chassis.geometry = g.chassis;
    this.driver.geometry = g.driver;
    this.driverBaseY = body.seat;
    body.wheels.forEach((w, i) => {
      const m = this.wheels[i];
      m.position.set(w.x, w.y, w.z);
      m.scale.set(w.w, w.r, w.r);
    });
    this.loadout = loadout;
    this.wheelMat.color.set(ch.accent === '#1d1537' ? '#ffd23f' : ch.accent);
    this.bgMat.uniforms.a.value.set(ch.color);
    this.bounce = 1;
    this.ch = ch;
  }

  setSize(w, h) {
    this.w = w;
    this.h = h;
    this.camera.aspect = w / h;
    this._view();
  }

  _view() {
    if (!this.w) return;
    const w = this.w, h = this.h;
    // Shift the projection so the kart sits in the left half of the screen.
    this.camera.setViewOffset(w, h, (0.5 - this.offsetX) * w, h * 0.17, w, h);
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    this.time += dt;
    this.angle += dt * 0.5;
    this.turn.rotation.y = this.angle;
    this.podium.rotation.y = this.angle;
    this.bounce = Math.max(0, this.bounce - dt * 2.2);
    const b = Math.sin((1 - this.bounce) * Math.PI) * this.bounce;
    this.turn.position.y = b * 0.6;
    this.driver.rotation.z = Math.sin(this.time * 2.2) * 0.04;
    this.driver.position.y = (this.driverBaseY || 0) + Math.abs(Math.sin(this.time * 3)) * 0.03;
  }

  // Square head-and-shoulders portraits as data URLs, by racer id. Each one is drawn the first
  // time something reads it (a racer card, a lobby row), not all 23 at startup. (Drawing the rest in the
  // background was tried: it competes with menu work for the main thread, so they stay on demand.)
  portraits(renderer, size = 128) {
    const urls = {};
    for (const ch of [...CHARACTERS, ...STORY_CHARS]) {
      Object.defineProperty(urls, ch.id, {
        enumerable: true, configurable: true,
        get: () => {
          const url = this._portrait(renderer, ch, size);
          Object.defineProperty(urls, ch.id, { value: url, enumerable: true });
          return url;
        },
      });
    }
    return urls;
  }

  _portrait(renderer, ch, size) {
    const S = size * 2;
    if (!this._pt || this._pt.S !== S) {
      const big = document.createElement('canvas');
      big.width = big.height = S;
      const out = document.createElement('canvas');
      out.width = out.height = size;
      // linear -> sRGB lookup
      const lut = new Uint8Array(256);
      for (let i = 0; i < 256; i++) {
        const v = i / 255;
        const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
        lut[i] = Math.round(Math.min(1, Math.max(0, s)) * 255);
      }
      this._pt = { S, cam: new THREE.PerspectiveCamera(30, 1, 0.1, 50), buf: new Uint8Array(S * S * 4), bctx: big.getContext('2d'), big, octx: out.getContext('2d'), out, lut };
    }
    const { cam, buf, bctx, big, octx, out, lut } = this._pt;
    // The turntable is borrowed and put back once the cards being built have read their portraits.
    if (!this._ptSaved) {
      this._ptSaved = { angle: this.angle, ch: this.ch, lo: this.loadout, pos: this.turn.position.y, bg: this.bgMat.uniforms.a.value.clone() };
      queueMicrotask(() => {
        const sv = this._ptSaved;
        this._ptSaved = null;
        sv.rt.dispose();
        this.podium.visible = true;
        this.setChar(sv.ch, sv.lo);
        this.bgMat.uniforms.a.value.copy(sv.bg);
        this.angle = sv.angle;
        this.turn.position.y = sv.pos;
        this.bounce = 0;
      });
      this._ptSaved.rt = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true });
    }
    const rt = this._ptSaved.rt;
    this.turn.position.y = 0;
    this.turn.rotation.y = 0.5;
    this.podium.visible = false;
    this.setChar(ch, { hat: null });
    this.bounce = 0;
    this.driver.position.y = 0;
    this.driver.rotation.z = 0;
    cam.position.set(1.05, 2.05, 2.55);
    cam.lookAt(0.05, 1.45, 0.15);
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(this.scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
    renderer.setRenderTarget(was);
    const img = bctx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      const src = (S - 1 - y) * S * 4;
      const dst = y * S * 4;
      for (let x = 0; x < S * 4; x += 4) {
        img.data[dst + x] = lut[buf[src + x]];
        img.data[dst + x + 1] = lut[buf[src + x + 1]];
        img.data[dst + x + 2] = lut[buf[src + x + 2]];
        img.data[dst + x + 3] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);
    octx.clearRect(0, 0, size, size);
    octx.drawImage(big, 0, 0, size, size);
    return out.toDataURL('image/png');
  }
}

