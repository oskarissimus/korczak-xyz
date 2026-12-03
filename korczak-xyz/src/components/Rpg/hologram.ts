import * as THREE from 'three';

/**
 * What stands where something is still on its way (owner, 3 Dec 2026, from the accepted mockup,
 * variant 1 of five: "just a loading like 1, the same for assets as for NPCs, scaled to the asset's
 * or the NPC's size, so the player knows something is about to load and appear there"). A pale-blue
 * wire cage the size of what is coming, and a bright ring that sweeps up and down it as if scanning
 * it in. It deliberately does not say *what* is coming: a person and a house get the same cylinder,
 * only sized differently, and a person who is still a hologram has no name tag and cannot be talked
 * to (`RpgScene`).
 *
 * The materials are shared by every hologram (additive, no depth write, so they never hide what is
 * behind them and never cast a shadow); the geometry is each one's own, sized to it.
 */
const COLOR = 0x7fe8ff;
const BRIGHT = 0xd8fbff;

const fill = new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const wire = new THREE.LineBasicMaterial({ color: COLOR, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false });
const ring = new THREE.MeshBasicMaterial({ color: BRIGHT, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const sweep = new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const base = new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

/** One sweep up and back, in seconds. */
export const SWEEP_SECONDS = 4;

export interface Hologram {
  /** Stands on the ground at its origin; add it wherever the thing will stand. */
  object: THREE.Group;
  /** `t` is the scene's clock in seconds; each hologram sweeps at its own phase. */
  update(t: number): void;
  dispose(): void;
}

/**
 * A hologram `height` tall and `width` across, on the ground at its origin. Narrow things (a
 * person, a lamp) get fewer, coarser segments than a hall, so the wire reads at every size.
 */
export function hologram(height: number, width: number, phase = Math.random() * SWEEP_SECONDS): Hologram {
  const h = Math.max(0.3, height);
  const r = Math.max(0.2, width / 2);
  const radial = r < 0.6 ? 10 : r < 2 ? 12 : 16;
  const rows = Math.max(2, Math.min(6, Math.round(h / 1.1)));
  const object = new THREE.Group();
  object.name = 'hologram';
  object.userData.hologram = true;

  const body = new THREE.CylinderGeometry(r, r, h, radial, rows, true);
  const cage = new THREE.Mesh(body, fill);
  cage.position.y = h / 2;
  const edges = new THREE.WireframeGeometry(body);
  const lines = new THREE.LineSegments(edges, wire);
  lines.position.y = h / 2;

  const band = Math.max(0.025, Math.min(0.08, r * 0.04));
  const ringGeo = new THREE.TorusGeometry(r * 1.08, band, 6, radial * 4);
  const scanner = new THREE.Mesh(ringGeo, ring);
  scanner.rotation.x = Math.PI / 2;
  const discGeo = new THREE.CircleGeometry(r * 1.08, radial * 4);
  const disc = new THREE.Mesh(discGeo, sweep);
  disc.rotation.x = -Math.PI / 2;
  const footGeo = new THREE.RingGeometry(r * 1.05, r * 1.25, radial * 4);
  const foot = new THREE.Mesh(footGeo, base);
  foot.rotation.x = -Math.PI / 2;
  foot.position.y = 0.03;

  for (const o of [cage, lines, scanner, disc, foot]) {
    o.castShadow = false;
    o.receiveShadow = false;
    o.renderOrder = 2;
  }
  object.add(cage, lines, scanner, disc, foot);

  return {
    object,
    update(t: number) {
      // Up and down, slowing at either end, as a scanner would.
      const y = (0.5 - 0.5 * Math.cos(((t + phase) / SWEEP_SECONDS) * Math.PI * 2)) * h;
      scanner.position.y = y;
      disc.position.y = y;
    },
    dispose() {
      object.removeFromParent();
      for (const g of [body, edges, ringGeo, discGeo, footGeo]) g.dispose();
    },
  };
}

/** A person's hologram: as tall as they will be, as wide as a body with its arms down. */
export function personHologram(height: number): Hologram {
  return hologram(height, Math.max(0.7, height * 0.42));
}
