import {
  BufferGeometry, Color, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Material, Matrix4,
  MeshBasicMaterial, MeshLambertMaterial, Quaternion, Scene, Vector3,
} from 'three';

export type Finish = 'lit' | 'glow' | 'ghost';

interface Pool {
  mesh: InstancedMesh;
  gait: InstancedBufferAttribute;
  count: number;
}

export interface Put {
  pitch?: number;
  roll?: number;
  scale?: number | [number, number, number];
  tint?: number;
  /** Walk cycle position, and how far the legs swing. */
  phase?: number;
  stride?: number;
}

/** Adds the leg swing to a stock material: vertices tagged by `Shape.limb` rotate around their hinge. */
function walkable<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 swing;\nattribute vec2 gait;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float swingAngle = swing.z * gait.y * sin(gait.x);
        float swingS = sin(swingAngle), swingC = cos(swingAngle);
        vec2 swingP = transformed.yz - swing.xy;
        transformed.yz = swing.xy + vec2(swingP.x * swingC - swingP.y * swingS, swingP.x * swingS + swingP.y * swingC);`);
  };
  return material;
}

/**
 * Immediate-mode drawing on top of instancing: everything is submitted again each frame
 * and each model costs one draw call, however many copies are on screen.
 */
export class Batch {
  private pools = new Map<string, Pool>();
  private sources: Map<string, { geometry: BufferGeometry; finish: Finish }>;
  private materials: Record<Finish, Material>;
  private m = new Matrix4();
  private p = new Vector3();
  private q = new Quaternion();
  private e = new Euler(0, 0, 0, 'YXZ');
  private s = new Vector3();
  private c = new Color();

  constructor(private scene: Scene, sources: Map<string, { geometry: BufferGeometry; finish: Finish }>) {
    this.sources = sources;
    this.materials = {
      lit: walkable(new MeshLambertMaterial({ vertexColors: true })),
      glow: walkable(new MeshBasicMaterial({ vertexColors: true, fog: false })),
      ghost: walkable(new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false })),
    };
  }

  begin() {
    for (const pool of this.pools.values()) pool.count = 0;
  }

  put(name: string, x: number, y: number, z: number, yaw = 0, o: Put = {}) {
    const pool = this.room(name);
    const i = pool.count++;
    const scale = o.scale ?? 1;
    this.p.set(x, y, z);
    this.q.setFromEuler(this.e.set(o.pitch ?? 0, yaw, o.roll ?? 0));
    if (typeof scale === 'number') this.s.setScalar(scale);
    else this.s.set(scale[0], scale[1], scale[2]);
    pool.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    pool.mesh.setColorAt(i, this.c.set(o.tint ?? 0xffffff));
    pool.gait.setXY(i, o.phase ?? 0, o.stride ?? 0);
  }

  end() {
    for (const pool of this.pools.values()) {
      pool.mesh.count = pool.count;
      pool.mesh.visible = pool.count > 0;
      if (!pool.count) continue;
      const { instanceMatrix, instanceColor } = pool.mesh;
      for (const [attr, size] of [[instanceMatrix, 16], [instanceColor!, 3], [pool.gait, 2]] as const) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, pool.count * size);
        attr.needsUpdate = true;
      }
    }
  }

  private room(name: string): Pool {
    const pool = this.pools.get(name);
    if (!pool) return this.grow(name, 16);
    return pool.count < pool.mesh.instanceMatrix.count ? pool : this.grow(name, pool.count * 2, pool);
  }

  private grow(name: string, capacity: number, old?: Pool): Pool {
    const source = this.sources.get(name);
    if (!source) throw new Error(`Unknown model "${name}"`);
    const geometry = new BufferGeometry();
    for (const [key, attr] of Object.entries(source.geometry.attributes)) geometry.setAttribute(key, attr);
    const gait = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    gait.setUsage(DynamicDrawUsage);
    geometry.setAttribute('gait', gait);
    const mesh = new InstancedMesh(geometry, this.materials[source.finish], capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = source.finish === 'lit' && !name.startsWith('ground');
    mesh.receiveShadow = source.finish === 'lit';
    if (source.finish === 'ghost') mesh.renderOrder = 5;
    if (old) {
      (mesh.instanceMatrix.array as Float32Array).set(old.mesh.instanceMatrix.array);
      (mesh.instanceColor.array as Float32Array).set(old.mesh.instanceColor!.array);
      (gait.array as Float32Array).set(old.gait.array);
      this.scene.remove(old.mesh);
      old.mesh.dispose();
    }
    this.scene.add(mesh);
    const pool = { mesh, gait, count: old?.count ?? 0 };
    this.pools.set(name, pool);
    return pool;
  }
}
