export type PointRole =
  | 'outline'
  | 'ornament'
  | 'trunk'
  | 'star'
  | 'antler'
  | 'nose'
  | 'tail'
  | 'hoof';

export type ReindeerPart =
  | 'body'
  | 'neck'
  | 'head'
  | 'nose'
  | 'ear'
  | 'antler'
  | 'tail'
  | 'frontLegL'
  | 'frontLegR'
  | 'backLegL'
  | 'backLegR'
  | 'none';

export interface Point3D {
  x: number;
  y: number;
  z: number;
  role: PointRole;
  part?: ReindeerPart;
  /** Normalized position along limb (0 = shoulder/hip joint, 1 = hoof) */
  limbT?: number;
  /** Pivot origin for articulated limbs */
  pivotX?: number;
  pivotY?: number;
  pivotZ?: number;
  /** Local offset from bone centerline for limb thickness */
  localZ?: number;
}

function createSvgPathElement(d: string): SVGPathElement {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  return path;
}

/**
 * Samples an SVG path string into normalized 3D points with subtle volumetric depth.
 */
export function svgPathTo3DPoints(
  d: string,
  count = 460,
  targetSize = 4.6,
  depthSpread = 0.65
): Point3D[] {
  const path = createSvgPathElement(d);
  const totalLength = path.getTotalLength();
  if (totalLength === 0) return [];

  const raw: { x: number; y: number }[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < count; i++) {
    const p = path.getPointAtLength((i / count) * totalLength);
    raw.push({ x: p.x, y: p.y });
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const scale = targetSize / span;

  return raw.map((p, idx) => {
    const nx = (p.x - cx) * scale;
    const ny = -(p.y - cy) * scale;
    const layer = idx % 3 === 0 ? 1 : idx % 3 === 1 ? -1 : 0;
    const radialWeight = Math.max(0.2, 1 - Math.abs(nx) / (targetSize * 0.6));
    const nz = layer * depthSpread * radialWeight * 0.55 + Math.sin(idx * 1.7) * 0.12;
    const isAntler = ny > 1.05 && nx > -0.25 && nx < 1.15;
    return {
      x: nx,
      y: ny,
      z: nz,
      role: isAntler ? 'antler' : 'outline',
      part: 'none',
    };
  });
}

export async function fetchSvgTo3DPoints(
  url: string,
  count = 460,
  targetSize = 4.6
): Promise<Point3D[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch SVG: ${url}`);
  const svgText = await res.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const paths = [...doc.querySelectorAll('path')]
    .map((el) => el.getAttribute('d'))
    .filter((d): d is string => Boolean(d));

  if (paths.length === 0) return [];
  return svgPathTo3DPoints(paths.join(' '), count, targetSize);
}

/**
 * Generates an anatomically sculpted 3D reindeer with:
 * - Sculpted ribcage, waist, hindquarters & upturned tail
 * - Arched neck, deer head, tapered muzzle, glowing nose & ears
 * - Symmetric branching 3D antlers (brow, bez, and crown tines)
 * - 4 articulated legs tagged for real-time galloping kinematics
 */
export function generateRealisticReindeer3DPoints(count = 620): Point3D[] {
  const pts: Point3D[] = [];

  const samplePolyline = (
    nodes: [number, number, number][],
    samples: number,
    radius: number,
    role: PointRole,
    part: ReindeerPart
  ) => {
    for (let i = 0; i < samples; i++) {
      const t = i / Math.max(1, samples - 1);
      const scaled = t * (nodes.length - 1);
      const idx = Math.min(nodes.length - 2, Math.floor(scaled));
      const frac = scaled - idx;
      const a = nodes[idx];
      const b = nodes[idx + 1];
      const ang = i * 2.39996;
      const r = radius * (0.4 + 0.6 * ((i % 3) / 2));
      pts.push({
        x: a[0] + (b[0] - a[0]) * frac + Math.cos(ang) * r * 0.45,
        y: a[1] + (b[1] - a[1]) * frac + Math.sin(ang) * r * 0.45,
        z: a[2] + (b[2] - a[2]) * frac + Math.sin(ang * 1.7) * r,
        role,
        part,
      });
    }
  };

  // Allocation weights across body parts
  const bodyCount = Math.round(count * 0.30);
  const neckCount = Math.round(count * 0.11);
  const headCount = Math.round(count * 0.12);
  const antlerCount = Math.round(count * 0.21);
  const tailCount = Math.round(count * 0.04);
  const earCount = Math.round(count * 0.04);
  const perLegCount = Math.max(14, Math.floor((count - bodyCount - neckCount - headCount - antlerCount - tailCount - earCount) / 4));

  // 1. Sculpted 3D Torso (chest at +0.75 -> waist at -0.15 -> rump at -0.92)
  for (let i = 0; i < bodyCount; i++) {
    const u = (i / bodyCount); // along spine 0 (rump) .. 1 (chest)
    const x = -0.92 + u * 1.68;

    // Anatomical dorsal & ventral profile
    const chestFactor = Math.exp(-Math.pow((u - 0.82) / 0.24, 2));
    const rumpFactor = Math.exp(-Math.pow((u - 0.16) / 0.22, 2));
    const taperEnds = Math.sin(Math.pow(u, 0.85) * Math.PI);

    const ry = (0.27 + chestFactor * 0.16 + rumpFactor * 0.09) * (0.45 + 0.55 * taperEnds);
    const rz = (0.20 + chestFactor * 0.10 + rumpFactor * 0.07) * (0.42 + 0.58 * taperEnds);
    const centerY = 0.08 + chestFactor * 0.04 + rumpFactor * 0.05;

    const theta = (i * 2.39996) % (Math.PI * 2);
    const shell = i % 4 === 0 ? 0.72 : 1.0;

    pts.push({
      x,
      y: centerY + Math.sin(theta) * ry * shell,
      z: Math.cos(theta) * rz * shell,
      role: 'outline',
      part: 'body',
    });
  }

  // 2. Arched Neck (chest/withers up to skull base)
  for (let i = 0; i < neckCount; i++) {
    const t = i / Math.max(1, neckCount - 1);
    const cx = 0.62 + Math.pow(t, 0.88) * 0.56;
    const cy = 0.24 + Math.sin(t * Math.PI * 0.52) * 0.78;
    const radY = 0.25 * (1 - t * 0.48);
    const radZ = 0.18 * (1 - t * 0.42);
    const theta = (i * 2.39996) % (Math.PI * 2);
    pts.push({
      x: cx + Math.cos(theta) * radY * 0.55,
      y: cy + Math.sin(theta) * radY * 0.65,
      z: Math.cos(theta * 1.3) * radZ,
      role: 'outline',
      part: 'neck',
    });
  }

  // 3. Sculpted Deer Head, Tapered Muzzle & Glowing Nose
  for (let i = 0; i < headCount; i++) {
    const t = i / Math.max(1, headCount - 1);
    if (t > 0.88) {
      // Rudolph nose cluster at tip of muzzle
      const ang = i * 2.1;
      pts.push({
        x: 1.72 + Math.cos(ang) * 0.035,
        y: 0.96 + Math.sin(ang) * 0.035,
        z: Math.sin(ang * 1.5) * 0.035,
        role: 'nose',
        part: 'nose',
      });
    } else {
      const u = t / 0.88; // 0 = cranium back, 1 = muzzle tip
      const cx = 1.12 + u * 0.58;
      const cy = 1.08 - u * 0.13 + Math.sin(u * Math.PI) * 0.04;
      const rad = 0.16 * (1 - u * 0.62);
      const theta = (i * 2.39996) % (Math.PI * 2);
      pts.push({
        x: cx,
        y: cy + Math.sin(theta) * rad,
        z: Math.cos(theta) * rad * 0.78,
        role: 'outline',
        part: 'head',
      });
    }
  }

  // 4. Ears (Left & Right)
  const halfEars = Math.floor(earCount / 2);
  samplePolyline(
    [
      [1.08, 1.20, 0.09],
      [0.98, 1.34, 0.18],
      [0.90, 1.44, 0.22],
    ],
    halfEars,
    0.03,
    'outline',
    'ear'
  );
  samplePolyline(
    [
      [1.08, 1.20, -0.09],
      [0.98, 1.34, -0.18],
      [0.90, 1.44, -0.22],
    ],
    earCount - halfEars,
    0.03,
    'outline',
    'ear'
  );

  // 5. Realistic Branching 3D Antlers (Left & Right)
  const perSideAntler = Math.floor(antlerCount / 2);
  for (const side of [1, -1]) {
    const mainCount = Math.round(perSideAntler * 0.44);
    const browCount = Math.round(perSideAntler * 0.18);
    const bezCount = Math.round(perSideAntler * 0.18);
    const crownCount = Math.max(4, perSideAntler - mainCount - browCount - bezCount);

    // Main sweeping antler beam
    samplePolyline(
      [
        [1.14, 1.23, side * 0.08],
        [1.02, 1.52, side * 0.18],
        [0.88, 1.84, side * 0.28],
        [0.90, 2.12, side * 0.34],
        [1.10, 2.32, side * 0.28],
      ],
      mainCount,
      0.028,
      'antler',
      'antler'
    );
    // Brow tine forward over forehead
    samplePolyline(
      [
        [1.06, 1.44, side * 0.15],
        [1.24, 1.52, side * 0.18],
        [1.38, 1.56, side * 0.15],
      ],
      browCount,
      0.022,
      'antler',
      'antler'
    );
    // Bez / middle tine
    samplePolyline(
      [
        [0.93, 1.74, side * 0.25],
        [1.10, 1.84, side * 0.28],
        [1.24, 1.94, side * 0.24],
      ],
      bezCount,
      0.022,
      'antler',
      'antler'
    );
    // Upper crown fork
    samplePolyline(
      [
        [0.89, 2.02, side * 0.32],
        [0.78, 2.24, side * 0.38],
        [0.72, 2.38, side * 0.36],
      ],
      crownCount,
      0.02,
      'antler',
      'antler'
    );
  }

  // 6. Upturned Fluffy Tail
  samplePolyline(
    [
      [-0.92, 0.30, 0],
      [-1.06, 0.42, 0],
      [-1.14, 0.56, 0],
    ],
    tailCount,
    0.055,
    'tail',
    'tail'
  );

  // 7. Four Articulated Legs (stored in neutral rest pose relative to pivot; animated each frame)
  const addLeg = (
    part: 'frontLegL' | 'frontLegR' | 'backLegL' | 'backLegR',
    pivotX: number,
    pivotY: number,
    pivotZ: number
  ) => {
    for (let i = 0; i < perLegCount; i++) {
      const limbT = i / Math.max(1, perLegCount - 1);
      const localZ = ((i % 3) - 1) * 0.032;
      const isHoof = limbT > 0.88;
      pts.push({
        x: pivotX,
        y: pivotY - limbT * 1.18,
        z: pivotZ + localZ,
        role: isHoof ? 'hoof' : 'outline',
        part,
        limbT,
        pivotX,
        pivotY,
        pivotZ,
        localZ,
      });
    }
  };

  addLeg('frontLegL', 0.58, -0.04, 0.21);
  addLeg('frontLegR', 0.58, -0.04, -0.21);
  addLeg('backLegL', -0.72, 0.02, 0.21);
  addLeg('backLegR', -0.72, 0.02, -0.21);

  return pts;
}

/**
 * Computes the animated 3D world coordinate of a reindeer point during a bounding gallop cycle.
 */
export function evaluateReindeerPose(
  p: Point3D,
  gallopPhase: number,
  out: { x: number; y: number; z: number }
) {
  // Whole-body galloping vertical arc & subtle pitch
  const bodyBobY = Math.sin(gallopPhase) * 0.15;
  const pitch = Math.cos(gallopPhase) * 0.085;
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  let lx = p.x;
  let ly = p.y;
  let lz = p.z;

  const part = p.part;

  if (
    part === 'frontLegL' ||
    part === 'frontLegR' ||
    part === 'backLegL' ||
    part === 'backLegR'
  ) {
    const isFront = part === 'frontLegL' || part === 'frontLegR';
    const isLeft = part === 'frontLegL' || part === 'backLegL';
    const sideOffset = isLeft ? 0 : 0.48;
    const phase = gallopPhase + (isFront ? 0 : Math.PI * 0.82) + sideOffset;

    const pivotX = p.pivotX ?? 0;
    const pivotY = p.pivotY ?? 0;
    const pivotZ = p.pivotZ ?? 0;
    const limbT = p.limbT ?? 0;
    const localZ = p.localZ ?? 0;

    // Anatomical two-segment stride angles
    let upperAngle: number;
    let kneeBend: number;

    if (isFront) {
      // Front legs reach forward and tuck cleanly at the knee
      const swing = Math.sin(phase);
      upperAngle = 0.28 + swing * 0.72; // + = forward reach
      kneeBend = -0.35 - Math.max(0, swing + 0.35) * 0.78; // fold forearm back under knee
    } else {
      // Hind legs thrust backward and tuck forward in flight
      const swing = Math.sin(phase);
      upperAngle = -0.24 + swing * 0.68;
      kneeBend = 0.42 - Math.max(0, -swing + 0.25) * 0.65;
    }

    const upperLen = 0.56;
    const lowerLen = 0.62;
    const kneeX = pivotX + Math.sin(upperAngle) * upperLen;
    const kneeY = pivotY - Math.cos(upperAngle) * upperLen;

    if (limbT <= 0.48) {
      const segT = limbT / 0.48;
      lx = pivotX + (kneeX - pivotX) * segT;
      ly = pivotY + (kneeY - pivotY) * segT;
    } else {
      const segT = (limbT - 0.48) / 0.52;
      const lowerAngle = upperAngle + kneeBend;
      lx = kneeX + Math.sin(lowerAngle) * lowerLen * segT;
      ly = kneeY - Math.cos(lowerAngle) * lowerLen * segT;
    }
    lz = pivotZ + localZ;
  } else if (part === 'head' || part === 'nose' || part === 'ear' || part === 'antler') {
    // Graceful counter-nodding of head and antlers as reindeer bounds
    const headNod = Math.sin(gallopPhase - 0.5) * 0.045;
    lx += headNod * 0.6;
    ly += Math.sin(gallopPhase - 0.8) * 0.05;
  } else if (part === 'tail') {
    // Subtle tail bounce
    ly += Math.sin(gallopPhase * 2) * 0.035;
  }

  // Apply gentle whole-body pitch around center + vertical gallop bounce
  out.x = lx * cosP - ly * sinP;
  out.y = lx * sinP + ly * cosP + bodyBobY;
  out.z = lz;
}

/**
 * Generates a 3D conical Christmas tree with spiral garlands, tiered branches,
 * trunk, and a star anchor at the crown.
 */
export function generateChristmasTree3DPoints(count = 620): Point3D[] {
  const points: Point3D[] = [];
  const trunkCount = Math.floor(count * 0.08);
  const starCount = Math.floor(count * 0.1);
  const foliageCount = count - trunkCount - starCount;

  const turns = 6.5;
  const height = 4.2;
  const baseY = -1.75;
  const maxRadius = 1.85;

  for (let i = 0; i < foliageCount; i++) {
    const t = i / Math.max(1, foliageCount - 1);
    const angle = t * Math.PI * 2 * turns;
    const tierWave = 1 + 0.16 * Math.sin(t * Math.PI * 10);
    const radius = (1 - t * 0.94) * maxRadius * tierWave;
    const y = baseY + t * height;
    const radialJitter = i % 5 === 0 ? 0.82 : 1.0 + Math.sin(i * 3.1) * 0.06;

    points.push({
      x: Math.cos(angle) * radius * radialJitter,
      y,
      z: Math.sin(angle) * radius * radialJitter,
      role: i % 7 === 0 ? 'ornament' : 'outline',
      part: 'none',
    });
  }

  for (let i = 0; i < trunkCount; i++) {
    const t = i / Math.max(1, trunkCount - 1);
    const angle = (i * 2.39996) % (Math.PI * 2);
    const r = 0.24 + (i % 2) * 0.08;
    points.push({
      x: Math.cos(angle) * r,
      y: -2.35 + t * 0.62,
      z: Math.sin(angle) * r,
      role: 'trunk',
      part: 'none',
    });
  }

  const starCenterY = baseY + height + 0.35;
  const outerR = 0.42;
  const innerR = 0.17;
  for (let i = 0; i < starCount; i++) {
    const progress = (i / starCount) * 10;
    const seg = Math.floor(progress);
    const frac = progress - seg;
    const a0 = (seg * Math.PI) / 5 - Math.PI / 2;
    const a1 = ((seg + 1) * Math.PI) / 5 - Math.PI / 2;
    const r0 = seg % 2 === 0 ? outerR : innerR;
    const r1 = (seg + 1) % 2 === 0 ? outerR : innerR;

    const x = Math.cos(a0) * r0 * (1 - frac) + Math.cos(a1) * r1 * frac;
    const y = starCenterY + Math.sin(a0) * r0 * (1 - frac) + Math.sin(a1) * r1 * frac;
    const z = (i % 2 === 0 ? 1 : -1) * 0.09 * (1 - frac * 0.5);

    points.push({ x, y: starCenterY * 2 - y, z, role: 'star', part: 'none' });
  }

  return points;
}
