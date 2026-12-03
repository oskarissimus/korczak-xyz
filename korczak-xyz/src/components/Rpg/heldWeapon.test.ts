import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import type { Rig } from './characters';
import { handScale } from './heldWeapon';

/** A person as `buildMeshy` stands one: group > stand scaled to height > the file's own nodes > hand. */
function body(stand: number, armature = 1, person = 1) {
  const group = new THREE.Group();
  group.scale.setScalar(person);
  const s = new THREE.Group();
  s.scale.setScalar(stand);
  const arm = new THREE.Group();
  arm.scale.setScalar(armature);
  const hand = new THREE.Bone();
  hand.name = 'RightHand';
  hand.position.set(30, 120, 0);
  group.add(s);
  s.add(arm);
  arm.add(hand);
  const world = new THREE.Group();
  world.add(group);
  return { rig: { model: group } as unknown as Rig, hand };
}

/** How long a 0.35 m wand comes out in the world, put in the hand at `handScale`. */
function wandInWorld(rig: Rig, hand: THREE.Object3D) {
  const wand = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.35, 0.03));
  wand.scale.setScalar(handScale(rig, hand));
  hand.add(wand);
  wand.updateWorldMatrix(true, false);
  return new THREE.Box3().setFromObject(wand).getSize(new THREE.Vector3()).y;
}

describe('handScale', () => {
  it('undoes the stand a Meshy body is scaled to its height by', () => {
    const { rig, hand } = body(1.8);
    expect(handScale(rig, hand)).toBeCloseTo(1 / 1.8);
    expect(wandInWorld(rig, hand)).toBeCloseTo(0.35);
  });

  it("undoes a centimetre armature like the kit's", () => {
    const { rig, hand } = body(1, 0.01);
    expect(wandInWorld(rig, hand)).toBeCloseTo(0.35);
  });

  it('keeps a scale given to the whole person, so the weapon stays in proportion', () => {
    const { rig, hand } = body(1.8, 1, 0.5);
    expect(wandInWorld(rig, hand)).toBeCloseTo(0.175);
  });

  it('is 1 for a body built in metres', () => {
    const { rig, hand } = body(1);
    expect(handScale(rig, hand)).toBeCloseTo(1);
  });
});
