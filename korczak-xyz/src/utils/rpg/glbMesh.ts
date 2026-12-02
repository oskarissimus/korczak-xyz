/*
 * The first mesh of a GLB as three.js's GLTFLoader hands it to `People.standing` (`people.ts`): its
 * positions in the scene's space (the node's world matrix applied, as `geometry.applyMatrix4(
 * mesh.matrixWorld)` does) and its index, vertex for vertex in the file's order. The server's job
 * runner (`functions/src/rpg/jobRig.ts`) rigs a person from this, and the page puts that rig's
 * weights on the geometry GLTFLoader made, so the order is the whole point: nothing is welded,
 * sorted or dropped. Null for anything this does not read as GLTFLoader would — compressed meshes,
 * quantised or interleaved positions, sparse accessors, more than one primitive — and the page then
 * rigs the person itself. No three.js and no DOM: it is compiled into the functions.
 */

interface Accessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  normalized?: boolean;
  sparse?: unknown;
}

interface Node {
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: [number, number, number];
  rotation?: [number, number, number, number];
  scale?: [number, number, number];
}

interface Gltf {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: Node[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number }[] }[];
  accessors?: Accessor[];
  bufferViews?: { buffer?: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
  extensionsRequired?: string[];
}

export interface GlbMesh {
  positions: Float32Array;
  index: Uint32Array | null;
}

type Mat = number[]; // column-major 4×4, as glTF and three.js keep it

const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a: Mat, b: Mat): Mat {
  const out = new Array<number>(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

/** A node's own matrix: `matrix`, else translation × rotation × scale (three's `Matrix4.compose`). */
function localMatrix(n: Node): Mat {
  if (n.matrix && n.matrix.length === 16) return n.matrix.slice();
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

/** The first node with a mesh, depth first in the scene's order (`Object3D.traverse`), and its world matrix. */
function firstMesh(json: Gltf): { mesh: number; world: Mat } | null {
  const nodes = json.nodes ?? [];
  const roots = json.scenes?.[json.scene ?? 0]?.nodes ?? [];
  const visit = (i: number, parent: Mat, depth: number): { mesh: number; world: Mat } | null => {
    const n = nodes[i];
    if (!n || depth > 64) return null;
    const world = multiply(parent, localMatrix(n));
    if (n.mesh !== undefined) return { mesh: n.mesh, world };
    for (const c of n.children ?? []) {
      const hit = visit(c, world, depth + 1);
      if (hit) return hit;
    }
    return null;
  };
  for (const r of roots) {
    const hit = visit(r, IDENTITY, 0);
    if (hit) return hit;
  }
  return null;
}

export function glbMesh(bytes: ArrayBuffer): GlbMesh | null {
  const view = new DataView(bytes);
  if (bytes.byteLength < 28 || view.getUint32(0, true) !== 0x46546c67) return null;
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a) return null;
  let json: Gltf;
  try {
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength))) as Gltf;
  } catch {
    return null;
  }
  if ((json.extensionsRequired ?? []).length > 0) return null;
  const binStart = 20 + jsonLength + 8;
  if (binStart > bytes.byteLength) return null;
  const found = firstMesh(json);
  if (!found) return null;
  const prims = json.meshes?.[found.mesh]?.primitives ?? [];
  // Several primitives are several meshes under a group in GLTFLoader; not worth guessing at.
  if (prims.length !== 1 || (prims[0].mode ?? 4) !== 4) return null;
  const prim = prims[0];
  const pos = json.accessors?.[prim.attributes.POSITION];
  const pv = pos?.bufferView !== undefined ? json.bufferViews?.[pos.bufferView] : undefined;
  if (!pos || !pv || pos.sparse || pos.normalized || pos.componentType !== 5126 || pos.type !== 'VEC3' || (pv.byteStride && pv.byteStride !== 12) || (pv.buffer ?? 0) !== 0) return null;
  const pStart = binStart + (pv.byteOffset ?? 0) + (pos.byteOffset ?? 0);
  if (pStart + pos.count * 12 > bytes.byteLength) return null;
  const raw = new Float32Array(bytes.slice(pStart, pStart + pos.count * 12));
  let index: Uint32Array | null = null;
  if (prim.indices !== undefined) {
    const ia = json.accessors?.[prim.indices];
    const iv = ia?.bufferView !== undefined ? json.bufferViews?.[ia.bufferView] : undefined;
    if (!ia || !iv || ia.sparse || (iv.buffer ?? 0) !== 0) return null;
    const start = binStart + (iv.byteOffset ?? 0) + (ia.byteOffset ?? 0);
    const size = ia.componentType === 5125 ? 4 : ia.componentType === 5123 ? 2 : ia.componentType === 5121 ? 1 : 0;
    if (!size || (iv.byteStride && iv.byteStride !== size) || start + ia.count * size > bytes.byteLength) return null;
    const src = bytes.slice(start, start + ia.count * size);
    index = Uint32Array.from(size === 4 ? new Uint32Array(src) : size === 2 ? new Uint16Array(src) : new Uint8Array(src));
    for (let i = 0; i < index.length; i++) if (index[i] >= pos.count) return null;
  }
  // `Vector3.applyMatrix4`, w divided out, each result stored back as float32 as three does.
  const e = found.world;
  const positions = new Float32Array(raw.length);
  for (let i = 0; i < pos.count; i++) {
    const x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    positions[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    positions[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    positions[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
  }
  return { positions, index };
}
