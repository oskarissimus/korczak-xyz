import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';

import { readFileSync } from 'node:fs';

import { tPoseDonor } from '../../components/Rpg/people';
import { glbMesh } from './glbMesh';
import { armsOutOf, packRig, rigKey, sceneRig, unpackRig } from './rigKeys';
import { parseDonor } from './selfRig';
import tposeMale from './tposeMaleBones.json';

/** A GLB of one triangle-list mesh, nested under a transformed parent, no materials. */
function glb(positions: number[], index: number[], parent: Record<string, unknown>, child: Record<string, unknown>): ArrayBuffer {
  const pos = new Float32Array(positions);
  const idx = new Uint16Array(index);
  const idxBytes = Math.ceil(idx.byteLength / 4) * 4;
  const bin = new Uint8Array(idxBytes + pos.byteLength);
  bin.set(new Uint8Array(idx.buffer), 0);
  bin.set(new Uint8Array(pos.buffer), idxBytes);
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ ...parent, children: [1] }, { ...child, mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0, mode: 4 }] }],
    accessors: [
      { bufferView: 0, componentType: 5123, count: idx.length, type: 'SCALAR' },
      { bufferView: 1, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: [-9, -9, -9], max: [9, 9, 9] },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: idx.byteLength },
      { buffer: 0, byteOffset: idxBytes, byteLength: pos.byteLength },
    ],
    buffers: [{ byteLength: bin.byteLength }],
  };
  let text = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (text.length % 4)) % 4;
  text = new Uint8Array([...text, ...new Array(pad).fill(0x20)]);
  const total = 12 + 8 + text.length + 8 + bin.length;
  const out = new ArrayBuffer(total);
  const v = new DataView(out);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, text.length, true);
  v.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20, text.length).set(text);
  v.setUint32(20 + text.length, bin.length, true);
  v.setUint32(24 + text.length, 0x004e4942, true);
  new Uint8Array(out, 28 + text.length).set(bin);
  return out;
}

describe('glbMesh', () => {
  it('reads the first mesh as GLTFLoader does, the world matrix applied and the order kept', async () => {
    const positions = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0.3, 0.2, 0.9, -0.5, 0.4, 0.1];
    const index = [0, 1, 2, 2, 3, 4, 4, 1, 0];
    const bytes = glb(
      positions,
      index,
      { translation: [1, 2, 3], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], scale: [2, 2, 2] },
      { matrix: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0.5, 0, 0, 1] },
    );
    const mine = glbMesh(bytes)!;
    const gltf = await new GLTFLoader().parseAsync(bytes, '');
    let mesh: THREE.Mesh | null = null;
    gltf.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh;
    });
    const m = mesh as unknown as THREE.Mesh;
    gltf.scene.updateMatrixWorld(true);
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    expect(Array.from(mine.index!)).toEqual(Array.from(g.index!.array));
    const theirs = g.attributes.position.array as Float32Array;
    expect(mine.positions.length).toBe(theirs.length);
    for (let i = 0; i < theirs.length; i++) expect(mine.positions[i]).toBeCloseTo(theirs[i], 5);
  });

  it('refuses what it cannot read rather than guessing', () => {
    expect(glbMesh(new ArrayBuffer(64))).toBeNull();
  });
});

describe('rigKey', () => {
  it('is the key the page has always kept rigs under', () => {
    expect(rigKey('https://x/m.glb?alt=media&token=t', 'female', 1.68, 'skin', { tPosed: true })).toBe(
      'https://x/m.glb?alt=media&token=t?rig=1&body=female&height=1.68&w=skin&pose=t',
    );
    expect(rigKey('u', 'male', 1.85, 'fit', { tPosed: true, turned: true })).toBe('u?rig=1&body=male&height=1.85&w=fit&pose=t&turn=1');
  });
});

describe('sceneRig', () => {
  it('reads the body and height the scene will rig at off the prompt', () => {
    expect(sceneRig('person', '… one person only: a girl. A woman. Their clothes …')).toEqual({ body: 'female', height: 1.68 });
    expect(sceneRig('person', '… A man. …')).toEqual({ body: 'male', height: 1.78 });
    expect(sceneRig('hero', '… A man. …')).toEqual({ body: 'male', height: 1.85 });
    expect(sceneRig('enemy', 'a goblin')).toEqual({ body: 'male', height: 1.8 });
    expect(sceneRig('person', 'no gender said')).toBeNull();
    expect(sceneRig('clue', 'A man.')).toBeNull();
  });
});

describe('packRig', () => {
  it('round-trips', () => {
    const r = {
      positions: Float32Array.from([1, 2, 3, 4, 5, 6]),
      skinIndex: Uint16Array.from([0, 1, 2, 3, 4, 5, 6, 7]),
      skinWeight: Float32Array.from([0.5, 0.5, 0, 0, 1, 0, 0, 0]),
      joints: Float32Array.from([0, 1, 0]),
    };
    const back = unpackRig(packRig(r));
    expect(Array.from(back.positions)).toEqual(Array.from(r.positions));
    expect(Array.from(back.skinIndex)).toEqual(Array.from(r.skinIndex));
    expect(Array.from(back.joints)).toEqual(Array.from(r.joints));
  });
});

describe('armsOutOf', () => {
  it('tells a T-pose from arms at the sides', () => {
    // A column 1.8 tall with a bar across at 80 % of its height, 1.6 wide.
    const column = [0, 0, 0, 0.1, 1.8, 0];
    expect(armsOutOf([...column, -0.8, 1.44, 0, 0.8, 1.44, 0])).toBe(true);
    expect(armsOutOf([...column, -0.2, 1.44, 0, 0.2, 1.44, 0])).toBe(false);
  });
});

describe('tposeMaleBones.json', () => {
  it('is the male donor stood in the T-pose, as the page works it out (`tPoseDonor`)', () => {
    const buf = readFileSync('src/assets/rpg/people/donor_male.bin');
    const donor = tPoseDonor(parseDonor(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
    expect(tposeMale.length).toBe(donor.bones.length);
    donor.bones.forEach((b, i) => {
      expect(tposeMale[i].name).toBe(b.name);
      expect(tposeMale[i].parent).toBe(b.parent);
      b.world.forEach((v, a) => expect(tposeMale[i].world[a]).toBeCloseTo(v, 9));
    });
  });
});
