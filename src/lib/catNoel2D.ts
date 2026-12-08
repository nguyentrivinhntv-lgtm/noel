export interface AudioSample {
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  meowUntil?: number;
}

const ASPECT_X = 0.60;

const TRACE_DURATION = 3.5;
const FLY_DURATION = 0.85;
const WAVE_START = TRACE_DURATION + FLY_DURATION; // 4.35s
const WAVE_DURATION = 2.45;
const GREETING_TIME = WAVE_START + WAVE_DURATION; // 6.80s

const ASCII_RAMP = ' .:-=+*#%@';
const FUR_CHARS = ['=', '-', '~', ':', '*', '/', '\\'];

const CONTOUR_ANCHORS: [number, number][] = [
  [-12.5, -28.0],
  [-15.2, -18.0],
  [-16.2, -10.0],
  [-11.0, -2.5],
  [-15.2, 10.0],
  [-17.4, 23.0],
  [-13.0, 30.5],
  [0.0, 31.0],
  [13.0, 30.5],
  [22.5, 29.5],
  [25.5, 23.0],
  [21.5, 16.5],
  [16.0, 19.5],
  [15.2, 10.0],
  [11.0, -2.5],
  [16.2, -10.0],
  [15.2, -18.0],
  [12.5, -28.0],
  [6.5, -20.0],
  [0.0, -21.2],
  [-6.5, -20.0],
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleClosedContour(anchors: [number, number][], count: number): { x: number; y: number }[] {
  const n = anchors.length;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const u = (i / count) * n;
    const idx = Math.floor(u);
    const t = u - idx;
    const p0 = anchors[(idx - 1 + n) % n];
    const p1 = anchors[idx % n];
    const p2 = anchors[(idx + 1) % n];
    const p3 = anchors[(idx + 2) % n];
    pts.push({
      x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
      y: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
    });
  }
  return pts;
}

export class CatNoel2DRenderer {
  private isMobile: boolean;
  private cols = 192;
  private rows = 118;
  private cellH = 6;
  private cellW = 3.6;
  private lastW = 0;
  private lastH = 0;

  private sceneCanvas: HTMLCanvasElement;
  private sceneCtx: CanvasRenderingContext2D;
  private traceCanvas: HTMLCanvasElement;
  private traceCtx: CanvasRenderingContext2D;

  private contour: { x: number; y: number }[];
  private windowSnow: { x: number; y: number; r: number; speed: number }[];
  private roomDust: { x: number; y: number; phase: number; speed: number }[];
  private townLights: { x: number; y: number; phase: number; color: string }[];
  private sparks: { x: number; y: number; vx: number; vy: number; life: number }[];
  private batSparks: { x: number; y: number; vx: number; vy: number; life: number }[];
  private baubleAngle = 0;
  private baubleVel = 0;
  private baubleDragX: number | null = null;
  private baubleDragY: number | null = null;
  private petPulse = 0;
  private wasBatContact = false;
  private hearts: {
    x: number;
    y: number;
    vy: number;
    driftAmp: number;
    size: number;
    life: number;
    speed: number;
    phase: number;
    color: string;
  }[];
  private seqTime = 0;

  constructor(isMobile = false) {
    this.isMobile = isMobile;

    this.sceneCanvas = document.createElement('canvas');
    const sCtx = this.sceneCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) throw new Error('Could not initialize scene 2D context');
    this.sceneCtx = sCtx;

    this.traceCanvas = document.createElement('canvas');
    const tCtx = this.traceCanvas.getContext('2d', { willReadFrequently: true });
    if (!tCtx) throw new Error('Could not initialize trace 2D context');
    this.traceCtx = tCtx;

    this.contour = sampleClosedContour(CONTOUR_ANCHORS, 280);

    this.windowSnow = Array.from({ length: 42 }, (_, i) => ({
      x: -44 + ((i * 19) % 32),
      y: -36 + ((i * 11) % 48),
      r: 0.30 + (i % 3) * 0.16,
      speed: 3.6 + (i % 5) * 1.1,
    }));

    this.roomDust = Array.from({ length: 34 }, (_, i) => ({
      x: -60 + ((i * 29) % 120),
      y: -40 + ((i * 17) % 80),
      phase: i * 0.7,
      speed: 1.5 + (i % 4) * 0.5,
    }));

    this.townLights = Array.from({ length: 16 }, (_, i) => ({
      x: -42 + ((i * 7 + 3) % 28),
      y: 2 + ((i * 5) % 9),
      phase: i * 0.85,
      color: i % 2 === 0 ? '#fde68a' : '#fb923c',
    }));

    this.sparks = Array.from({ length: 34 }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: Math.random(),
    }));

    this.batSparks = Array.from({ length: 14 }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 1,
    }));

    const heartColors = ['#fb7185', '#f43f5e', '#f472b6', '#fda4af'];
    const heartSpots: [number, number][] = [
      [-18, -16],
      [18, -15],
      [-21, 2],
      [20, -2],
      [-17, 14],
      [17, 12],
      [-10, -26],
      [11, -25],
      [-23, -8],
      [22, 6],
    ];
    this.hearts = heartSpots.map(([hx, hy], i) => ({
      x: hx,
      y: hy,
      vy: 4.5 + (i % 3) * 1.4,
      driftAmp: 1.4 + (i % 3) * 0.6,
      size: 1.9 + (i % 3) * 0.45,
      life: i / heartSpots.length,
      speed: 0.34 + (i % 4) * 0.06,
      phase: i * 1.3,
      color: heartColors[i % heartColors.length],
    }));
  }

  private ensureGridSize(width: number, height: number) {
    if (width === this.lastW && height === this.lastH) return;
    this.lastW = width;
    this.lastH = height;

    // Fine ASCII cell size filling 100% of canvas edge-to-edge (zero black letterbox bars)
    const targetRows = this.isMobile ? 84 : 114;
    this.cellH = Math.max(5.2, height / targetRows);
    this.cellW = this.cellH * ASPECT_X;
    this.cols = Math.max(80, Math.ceil(width / this.cellW));
    this.rows = Math.max(60, Math.ceil(height / this.cellH));

    this.sceneCanvas.width = this.cols;
    this.sceneCanvas.height = this.rows;
    this.traceCanvas.width = this.cols;
    this.traceCanvas.height = this.rows;
  }

  public resetSequence() {
    this.seqTime = 0;
    this.baubleAngle = 0;
    this.baubleVel = 0;
    this.wasBatContact = false;
    for (const s of this.sparks) s.life = Math.random();
    for (const s of this.batSparks) s.life = 1;
    this.hearts.forEach((h, i) => {
      h.life = i / this.hearts.length;
    });
  }

  public beginBaubleDrag(screenX: number, screenY: number) {
    if (this.isPointOverBauble(screenX, screenY)) {
      this.baubleDragX = this.screenToVirtual(screenX, screenY).x;
      this.baubleDragY = this.screenToVirtual(screenX, screenY).y;
      this.baubleVel = 0;
      return true;
    }
    return false;
  }

  public updateBaubleDrag(screenX: number, screenY: number) {
    if (this.baubleDragX === null) return;
    const point = this.screenToVirtual(screenX, screenY);
    this.baubleDragX = Math.max(-4, Math.min(46, point.x));
    this.baubleDragY = Math.max(-34, Math.min(31, point.y));
  }

  public endBaubleDrag() {
    if (this.baubleDragX !== null && this.baubleDragY !== null) {
      const anchorX = 18.6;
      const baubleLen = 12.6;
      const dx = this.baubleDragX - anchorX;
      this.baubleAngle = Math.max(-0.22, Math.min(1.15, Math.asin(Math.max(-1, Math.min(1, dx / baubleLen)))));
      this.baubleVel = 2.2;
    }
    this.baubleDragX = null;
    this.baubleDragY = null;
  }

  public petCat() {
    this.petPulse = 1.25;
    this.baubleVel = Math.max(this.baubleVel, 2.8);
    this.hearts.forEach((heart, i) => {
      heart.life = (i % 4) * 0.08;
      heart.speed = 0.48 + (i % 3) * 0.08;
    });
  }

  private screenToVirtual(screenX: number, screenY: number) {
    const COLS = this.cols;
    const ROWS = this.rows;
    const centerRow = Math.floor(ROWS * 0.48);
    const virtualW = COLS * ASPECT_X;
    const virtualH = ROWS;
    const heroScale = Math.min(virtualW / 96, virtualH / 82);
    return {
      x: (screenX / this.cellW - COLS / 2) * ASPECT_X / heroScale,
      y: (screenY / this.cellH - centerRow) / heroScale,
    };
  }

  public isPointOverBauble(screenX: number, screenY: number) {
    if (this.baubleDragX !== null && this.baubleDragY !== null) {
      const point = this.screenToVirtual(screenX, screenY);
      return Math.hypot(point.x - this.baubleDragX, point.y - this.baubleDragY) < 5;
    }

    const point = this.screenToVirtual(screenX, screenY);
    const baubleX = 18.6 + Math.sin(this.baubleAngle) * 12.6;
    const baubleY = 1.2 + Math.cos(this.baubleAngle) * 12.6;
    return Math.hypot(point.x - baubleX, point.y - baubleY) < 5;
  }

  public isPointOverCat(screenX: number, screenY: number) {
    const COLS = this.cols;
    const ROWS = this.rows;
    const centerRow = Math.floor(ROWS * 0.48);
    const virtualW = COLS * ASPECT_X;
    const virtualH = ROWS;
    const heroScale = Math.min(virtualW / 96, virtualH / 82);

    const toScreenX = (vx: number) => (COLS / 2 + (vx * heroScale) / ASPECT_X) * this.cellW;
    const toScreenY = (vy: number) => (centerRow + vy * heroScale) * this.cellH;
    const cx = toScreenX(0);
    const cy = toScreenY(-10);
    const rx = Math.max(58, 18 * heroScale * this.cellW);
    const ry = Math.max(72, 42 * heroScale * this.cellH);

    return Math.hypot((screenX - cx) / rx, (screenY - cy) / ry) <= 1;
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dt: number,
    elapsed: number,
    audio: AudioSample
  ): { greetingReady: boolean } {
    this.seqTime += dt;
    this.petPulse = Math.max(0, this.petPulse - dt);
    this.ensureGridSize(width, height);

    const COLS = this.cols;
    const ROWS = this.rows;
    const cellW = this.cellW;
    const cellH = this.cellH;
    const centerRow = Math.floor(ROWS * 0.48);

    // Hero scale ensures Cat, Window & Tree always fit cleanly while Room extends edge-to-edge
    const virtualW = COLS * ASPECT_X;
    const virtualH = ROWS;
    const heroScale = Math.min(virtualW / 96, virtualH / 82);

    // Top-left corner in hero virtual space for the wave origin
    const cornerVirtualX = (-COLS * 0.44 * ASPECT_X) / heroScale;
    const cornerVirtualY = (-ROWS * 0.42) / heroScale;

    // -----------------------------------------------------------------------
    // PASS 1A: Paint Full-Bleed Noel Room Backdrop + Detailed Animated Cat
    // -----------------------------------------------------------------------
    const sb = this.sceneCtx;
    sb.setTransform(1, 0, 0, 1, 0, 0);
    sb.fillStyle = '#040814';
    sb.fillRect(0, 0, COLS, ROWS);

    sb.save();
    sb.translate(COLS / 2, centerRow);
    sb.scale(heroScale / ASPECT_X, heroScale);

    const roomHalfW = (virtualW * 0.54) / heroScale;
    const roomHalfH = (virtualH * 0.55) / heroScale;

    // Update interactive cat-bats-ornament physics once scene is revealed
    const treeSwayBase = Math.sin(elapsed * 1.35) * (1.1 + audio.bass * 0.6);
    const baubleAnchorX = 18.6 + treeSwayBase * 0.42;
    const baubleAnchorY = 1.2;
    const baubleLen = 12.6;

    // Cat tracks and reaches for a dragged bauble, otherwise uses its regular swat cycle.
    let swatExtend = 0;
    if (this.baubleDragX !== null && this.baubleDragY !== null) {
      swatExtend = 0.82;
    } else if (this.seqTime > WAVE_START + 1.4) {
      const batCycle = (elapsed + 1.2) % 4.2;
      if (batCycle < 0.85) {
        // Quick reach out -> tap -> retract
        swatExtend = Math.sin((batCycle / 0.85) * Math.PI);
      }
    }

    const inContact = swatExtend > 0.82;
    if (inContact && !this.wasBatContact) {
      // Cat paw bats the ornament -> strong outward impulse + sparkle burst!
      this.baubleVel = 7.2 + audio.bass * 2.4;
      const bxHit = baubleAnchorX + Math.sin(this.baubleAngle) * baubleLen;
      const byHit = baubleAnchorY + Math.cos(this.baubleAngle) * baubleLen;
      for (const sp of this.batSparks) {
        sp.life = 0;
        sp.x = bxHit - 1.2;
        sp.y = byHit;
        const ang = Math.random() * Math.PI * 2;
        const spd = 6 + Math.random() * 10;
        sp.vx = Math.cos(ang) * spd;
        sp.vy = Math.sin(ang) * spd - 2;
      }
    }
    this.wasBatContact = inContact;

    let baubleX: number;
    let baubleY: number;

    if (this.baubleDragX !== null && this.baubleDragY !== null) {
      baubleX = this.baubleDragX;
      baubleY = this.baubleDragY;
      this.baubleAngle = Math.max(-0.22, Math.min(1.15, Math.asin(Math.max(-1, Math.min(1, (baubleX - baubleAnchorX) / baubleLen)))));
    } else {
      // Damped pendulum integration for the interactive bauble
      const baubleAcc = -15.5 * Math.sin(this.baubleAngle) - 1.35 * this.baubleVel;
      this.baubleVel += baubleAcc * dt;
      this.baubleAngle += this.baubleVel * dt;
    // Prevent clipping too far left into the cat's torso
    if (this.baubleAngle < -0.22) {
      this.baubleAngle = -0.22;
      this.baubleVel = Math.abs(this.baubleVel) * 0.55;
    }

      baubleX = baubleAnchorX + Math.sin(this.baubleAngle) * baubleLen;
      baubleY = baubleAnchorY + Math.cos(this.baubleAngle) * baubleLen;
    }

    this.paintFullRoomBackground(sb, roomHalfW, roomHalfH, dt, elapsed, audio);
    this.paintNoelBackdrop(sb, dt, elapsed, audio);
    this.paintInteractiveBauble(sb, dt, baubleAnchorX, baubleAnchorY, baubleX, baubleY, audio);
    this.paintCuteCat(sb, elapsed, audio, swatExtend, this.petPulse, baubleX, baubleY);
    sb.restore();

    // -----------------------------------------------------------------------
    // PASS 1B: Paint Tracing Contour + Shooting Orb flying to Top-Left Corner
    // -----------------------------------------------------------------------
    const tb = this.traceCtx;
    tb.setTransform(1, 0, 0, 1, 0, 0);
    tb.fillStyle = '#02050d';
    tb.fillRect(0, 0, COLS, ROWS);

    tb.save();
    tb.translate(COLS / 2, centerRow);
    tb.scale(heroScale / ASPECT_X, heroScale);

    const traceProgress = Math.min(1, this.seqTime / TRACE_DURATION);
    const smoothTrace =
      traceProgress < 1
        ? traceProgress * traceProgress * (3 - 2 * traceProgress)
        : 1;

    const orbInfo = this.paintTracingComet(
      tb,
      dt,
      smoothTrace,
      audio,
      cornerVirtualX,
      cornerVirtualY
    );
    tb.restore();

    // -----------------------------------------------------------------------
    // PASS 2: Top-Left Wavefront Reveal -> Edge-to-Edge Dense ASCII Grid
    // -----------------------------------------------------------------------
    const sceneData = sb.getImageData(0, 0, COLS, ROWS).data;
    const traceData = tb.getImageData(0, 0, COLS, ROWS).data;

    const waveProgress = Math.max(
      0,
      Math.min(1, (this.seqTime - WAVE_START) / WAVE_DURATION)
    );
    const smoothWave = waveProgress * waveProgress * (3 - 2 * waveProgress);

    const originCol = COLS / 2 + (cornerVirtualX * heroScale) / ASPECT_X;
    const originRow = centerRow + cornerVirtualY * heroScale;
    const maxDist = Math.hypot((COLS - originCol) * ASPECT_X, ROWS - originRow) + 12;
    const waveRadius = smoothWave * maxDist;
    const waveBand = Math.max(5.5, COLS * 0.045);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.max(6, Math.ceil(cellH * 1.05));
    ctx.font = `bold ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

    let lastFill = '';

    for (let row = 0; row < ROWS; row++) {
      const py = Math.round((row + 0.5) * cellH);
      const dy = row - originRow;
      const dySq = dy * dy;

      for (let col = 0; col < COLS; col++) {
        const idx = (row * COLS + col) * 4;

        const dx = (col - originCol) * ASPECT_X;
        const dist = Math.sqrt(dx * dx + dySq);

        let reveal = 0;
        let waveRingGlow = 0;
        if (waveProgress > 0) {
          const edgeDiff = waveRadius - dist;
          if (edgeDiff >= 0) {
            reveal = Math.min(1, edgeDiff / 5.0);
          }
          if (waveProgress < 1) {
            waveRingGlow = Math.exp(-Math.pow(dist - waveRadius, 2) / (waveBand * waveBand));
          }
        }

        const tr = traceData[idx];
        const tg = traceData[idx + 1];
        const tbVal = traceData[idx + 2];

        const sr = sceneData[idx];
        const sg = sceneData[idx + 1];
        const sbVal = sceneData[idx + 2];

        const ringR = waveRingGlow * 175;
        const ringG = waveRingGlow * 220;
        const ringB = waveRingGlow * 255;

        const r = Math.min(255, Math.round(sr * reveal + tr * (1 - reveal * 0.72) + ringR));
        const g = Math.min(255, Math.round(sg * reveal + tg * (1 - reveal * 0.72) + ringG));
        const bl = Math.min(255, Math.round(sbVal * reveal + tbVal * (1 - reveal * 0.72) + ringB));

        const lum = (0.299 * r + 0.587 * g + 0.114 * bl) / 255;
        if (lum < 0.055) continue;

        const px = Math.round((col + 0.5) * cellW);

        const qr = (r >> 3) << 3;
        const qg = (g >> 3) << 3;
        const qb = (bl >> 3) << 3;
        const fill = `rgb(${qr},${qg},${qb})`;
        if (fill !== lastFill) {
          ctx.fillStyle = fill;
          lastFill = fill;
        }

        const rampIdx = Math.min(
          ASCII_RAMP.length - 1,
          Math.max(1, Math.floor(lum * (ASCII_RAMP.length - 1)))
        );

        const isGreyFur =
          reveal > 0.4 &&
          Math.abs(r - g) < 20 &&
          Math.abs(g - bl) < 24 &&
          lum > 0.30 &&
          lum < 0.90;

        const glyph =
          waveRingGlow > 0.45
            ? '*'
            : isGreyFur
            ? FUR_CHARS[(col * 3 + row * 7) % FUR_CHARS.length]
            : ASCII_RAMP[rampIdx];

        ctx.fillText(glyph, px, py);
      }
    }

    // -----------------------------------------------------------------------
    // PASS 3: Soft Luminous Glow Halos & Expanding Wave Ring
    // -----------------------------------------------------------------------
    const toScreenX = (vx: number) => (COLS / 2 + (vx * heroScale) / ASPECT_X) * cellW;
    const toScreenY = (vy: number) => (centerRow + vy * heroScale) * cellH;

    if (orbInfo && orbInfo.alpha > 0.02) {
      this.drawSoftHalo(
        ctx,
        toScreenX(orbInfo.x),
        toScreenY(orbInfo.y),
        cellH * heroScale * (7.2 + audio.bass * 3.0),
        `rgba(253, 224, 138, ${0.80 * orbInfo.alpha})`
      );
    }

    if (waveProgress > 0 && waveProgress < 0.98) {
      const ox = toScreenX(cornerVirtualX);
      const oy = toScreenY(cornerVirtualY);
      const screenRadius = waveRadius * cellH;
      const ringAlpha = (1 - waveProgress) * 0.42;
      ctx.save();
      ctx.strokeStyle = `rgba(186, 230, 253, ${ringAlpha})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(ox, oy, screenRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (smoothWave > 0.15) {
      const fadeIn = Math.min(1, (smoothWave - 0.15) / 0.5);
      const topSwayX = Math.sin(elapsed * 1.35) * (1.1 + audio.bass * 0.6);
      // Tree top star glow (tracks swaying treetop)
      this.drawSoftHalo(
        ctx,
        toScreenX(29 + topSwayX),
        toScreenY(-31.2),
        cellH * heroScale * (8.4 + audio.bass * 4.0),
        `rgba(253, 224, 71, ${0.44 * fadeIn})`
      );
      // Window moon glow
      this.drawSoftHalo(
        ctx,
        toScreenX(-23),
        toScreenY(-24),
        cellH * heroScale * 6.5,
        `rgba(253, 230, 138, ${0.24 * fadeIn})`
      );
      // Interactive batted bauble glow halo
      this.drawSoftHalo(
        ctx,
        toScreenX(baubleX),
        toScreenY(baubleY),
        cellH * heroScale * (4.2 + Math.abs(this.baubleVel) * 0.45 + audio.bass * 1.6),
        `rgba(251, 113, 133, ${0.42 * fadeIn})`
      );
      // Red ornaments glow (tracks swaying tree)
      for (const [ox, oy, weight] of [
        [24.5, -13, 0.72],
        [33, -3, 0.52],
        [21.5, 8, 0.34],
        [35.5, 16, 0.18],
      ]) {
        this.drawSoftHalo(
          ctx,
          toScreenX(ox + topSwayX * weight),
          toScreenY(oy),
          cellH * heroScale * (3.5 + audio.mid * 1.6),
          `rgba(244, 63, 94, ${0.30 * fadeIn})`
        );
      }

      // Cat fairy lights soft halos
      const lean = Math.sin(elapsed * 1.7) * 0.065;
      const bulbColors = ['#fbbf24', '#fb7185', '#34d399', '#38bdf8', '#f472b6'];
      const bulbs: [number, number][] = [
        [-11, 10],
        [-5, 14],
        [2, 16],
        [9, 19],
        [12, 23],
        [4, 26],
        [-4, 27],
        [-11, 28],
      ];
      bulbs.forEach(([bx, by], i) => {
        const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 3.8 + i * 0.9);
        const sx = toScreenX(bx + by * lean * 0.45);
        const sy = toScreenY(by);
        this.drawSoftHalo(
          ctx,
          sx,
          sy,
          cellH * heroScale * (2.6 + twinkle * 1.3 + audio.bass * 1.5),
          bulbColors[i % bulbColors.length],
          0.34 * fadeIn * twinkle
        );
      });

      // Floating Pop-and-Disappear Hearts around the cute cat
      const heartSpots: [number, number][] = [
        [-18, -16],
        [18, -15],
        [-21, 2],
        [20, -2],
        [-17, 14],
        [17, 12],
        [-10, -26],
        [11, -25],
        [-23, -8],
        [22, 6],
      ];
      this.hearts.forEach((h, i) => {
        h.life += dt * (h.speed + audio.bass * 0.14);
        if (h.life >= 1) {
          h.life = 0;
          const spot = heartSpots[(i + Math.floor(elapsed * 2)) % heartSpots.length];
          h.x = spot[0] + (Math.random() - 0.5) * 3.5;
          h.y = spot[1] + (Math.random() - 0.5) * 3.0;
        }

        // Smooth pop-in -> float up -> fade & disappear
        const popIn = Math.min(1, h.life / 0.22);
        const fadeOut = h.life > 0.55 ? Math.max(0, 1 - (h.life - 0.55) / 0.45) : 1;
        const alpha = popIn * fadeOut * fadeIn;
        if (alpha <= 0.02) return;

        const curVx = h.x + Math.sin(h.life * 7 + h.phase) * h.driftAmp;
        const curVy = h.y - h.life * h.vy * 2.2;
        const sx = toScreenX(curVx);
        const sy = toScreenY(curVy);
        const scalePop = (0.5 + 0.65 * Math.sin(popIn * Math.PI * 0.5)) * (1 + audio.bass * 0.18);
        const pxSize = cellH * heroScale * h.size * scalePop;

        this.drawHeartShape(ctx, sx, sy, pxSize, h.color, alpha);
      });
    }

    return {
      greetingReady: this.seqTime >= GREETING_TIME,
    };
  }

  private drawHeartShape(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    color: string,
    alpha: number
  ) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);

    // Subtle soft pink glow behind heart
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.45);
    g.addColorStop(0, 'rgba(251, 113, 133, 0.35)');
    g.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, size * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Crisp vector heart
    ctx.fillStyle = color;
    ctx.beginPath();
    const s = size * 0.55;
    ctx.moveTo(0, s * 0.65);
    ctx.bezierCurveTo(-s * 1.15, -s * 0.25, -s * 0.95, -s * 1.25, 0, -s * 0.42);
    ctx.bezierCurveTo(s * 0.95, -s * 1.25, s * 1.15, -s * 0.25, 0, s * 0.65);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawSoftHalo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    overrideAlpha?: number
  ) {
    ctx.save();
    if (overrideAlpha !== undefined) ctx.globalAlpha = overrideAlpha;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Paints a full-bleed cozy Christmas room extending to all 4 edges of the canvas:
   * - Subtle patterned winter wallpaper
   * - Warm wooden wainscoting + floorboards with planks
   * - Ceiling pine garlands & twinkling fairy lights across the top
   * - Drifting room golden bokeh dust
   */
  private paintFullRoomBackground(
    b: CanvasRenderingContext2D,
    halfW: number,
    halfH: number,
    dt: number,
    elapsed: number,
    audio: AudioSample
  ) {
    // 1. Cozy Deep Midnight-Teal Room Wallpaper
    const wallGrad = b.createLinearGradient(0, -halfH, 0, 26);
    wallGrad.addColorStop(0, '#0a1428');
    wallGrad.addColorStop(0.55, '#10203c');
    wallGrad.addColorStop(1, '#182438');
    b.fillStyle = wallGrad;
    b.fillRect(-halfW, -halfH, halfW * 2, halfH + 26);

    // Subtle vertical wallpaper stripes
    b.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let x = -Math.ceil(halfW); x <= halfW; x += 6) {
      b.fillRect(x, -halfH, 1.5, halfH + 24);
    }

    // Warm golden ambient fireplace/tree glow pooling in room center
    const roomGlow = b.createRadialGradient(18, 12, 4, 18, 12, halfW * 0.9);
    roomGlow.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
    roomGlow.addColorStop(0.6, 'rgba(217, 119, 6, 0.06)');
    roomGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    b.fillStyle = roomGlow;
    b.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

    // 2. Wooden Wainscoting Lower Wall + Floorboards across entire width
    b.fillStyle = '#3b2114';
    b.fillRect(-halfW, 18, halfW * 2, 10);
    b.fillStyle = '#5c3420';
    b.fillRect(-halfW, 17.5, halfW * 2, 1.4);

    // Wooden floor planks
    const floorGrad = b.createLinearGradient(0, 28, 0, halfH);
    floorGrad.addColorStop(0, '#462616');
    floorGrad.addColorStop(0.5, '#311a0e');
    floorGrad.addColorStop(1, '#1c0f08');
    b.fillStyle = floorGrad;
    b.fillRect(-halfW, 28, halfW * 2, halfH - 28);

    b.strokeStyle = '#201008';
    b.lineWidth = 0.7;
    for (let fy = 31; fy < halfH; fy += 4.5) {
      b.beginPath();
      b.moveTo(-halfW, fy);
      b.lineTo(halfW, fy);
      b.stroke();
    }

    // 3. Ceiling Pine Garlands & Twinkling Lights across full top edge
    const garlandY = -Math.min(halfH - 4, 38);
    const swagSpan = 28;
    const swagStart = -Math.ceil(halfW / swagSpan) * swagSpan;
    for (let sx = swagStart; sx < halfW + swagSpan; sx += swagSpan) {
      // Pine swag arc
      b.strokeStyle = '#15803d';
      b.lineWidth = 3.2;
      b.beginPath();
      b.moveTo(sx, garlandY);
      b.quadraticCurveTo(sx + swagSpan * 0.5, garlandY + 7.5, sx + swagSpan, garlandY);
      b.stroke();

      // Twinkling lights & red berries along garland
      for (let k = 1; k <= 5; k++) {
        const t = k / 6;
        const lx = sx + t * swagSpan;
        const ly = garlandY + Math.sin(t * Math.PI) * 5.6;
        const palette = ['#fde047', '#ef4444', '#38bdf8', '#f472b6', '#34d399'];
        const tw = 0.55 + 0.45 * Math.sin(elapsed * 3.2 + lx * 0.3);
        b.fillStyle = palette[k % palette.length];
        b.globalAlpha = tw * (0.75 + audio.treble * 0.25);
        b.beginPath();
        b.arc(lx, ly, 1.15, 0, Math.PI * 2);
        b.fill();
      }
      b.globalAlpha = 1;
    }

    // 4. Gentle Golden Floating Dust / Bokeh across the room
    for (const d of this.roomDust) {
      d.y -= d.speed * dt;
      if (d.y < -halfH) d.y = halfH;
      const tw = 0.35 + 0.45 * Math.sin(elapsed * 2.0 + d.phase);
      b.fillStyle = `rgba(253, 230, 138, ${tw * 0.45})`;
      b.fillRect(d.x + Math.sin(elapsed + d.phase) * 1.2, d.y, 0.85, 0.85);
    }
  }

  private paintNoelBackdrop(
    b: CanvasRenderingContext2D,
    dt: number,
    elapsed: number,
    audio: AudioSample
  ) {
    // 1. Frosted Window on the Left (-44 .. -13, -34 .. +12)
    const wx = -44;
    const wy = -33;
    const ww = 31;
    const wh = 45;

    b.save();
    b.beginPath();
    b.rect(wx, wy, ww, wh);
    b.clip();

    const skyGrad = b.createLinearGradient(wx, wy, wx, wy + wh);
    skyGrad.addColorStop(0, '#091530');
    skyGrad.addColorStop(0.65, '#142950');
    skyGrad.addColorStop(1, '#1e3966');
    b.fillStyle = skyGrad;
    b.fillRect(wx, wy, ww, wh);

    // Moon & warm bokeh orbs outside window
    const bokeh: [number, number, number, string][] = [
      [-23, -24, 4.4, 'rgba(253, 230, 138, 0.95)'],
      [-36, -18, 3.8, 'rgba(251, 146, 60, 0.68)'],
      [-18, -4, 4.2, 'rgba(147, 197, 253, 0.58)'],
      [-34, 0, 3.6, 'rgba(252, 211, 77, 0.62)'],
      [-26, -12, 2.8, 'rgba(253, 186, 116, 0.50)'],
    ];
    for (const [bx, by, br, bcol] of bokeh) {
      b.fillStyle = bcol;
      b.beginPath();
      b.arc(bx, by, br, 0, Math.PI * 2);
      b.fill();
    }

    // Little snowy pine town silhouettes outside
    b.fillStyle = '#071124';
    for (const [px, ph] of [
      [-39, 14],
      [-33, 11],
      [-27, 15],
      [-20, 12],
    ]) {
      b.beginPath();
      b.moveTo(px, wy + wh - ph);
      b.lineTo(px - 4.4, wy + wh);
      b.lineTo(px + 4.4, wy + wh);
      b.closePath();
      b.fill();
    }

    // Distant warm town window sparkles
    for (const tl of this.townLights) {
      const tw = 0.5 + 0.5 * Math.sin(elapsed * 2.5 + tl.phase);
      b.fillStyle = tl.color;
      b.globalAlpha = 0.45 + tw * 0.5;
      b.fillRect(tl.x, tl.y, 0.95, 0.95);
    }
    b.globalAlpha = 1;

    // Falling snow inside window
    b.fillStyle = 'rgba(241, 245, 249, 0.9)';
    for (const s of this.windowSnow) {
      s.y += s.speed * dt;
      if (s.y > wy + wh) s.y = wy - 1;
      b.beginPath();
      b.arc(s.x + Math.sin(elapsed + s.y * 0.2) * 0.65, s.y, s.r, 0, Math.PI * 2);
      b.fill();
    }

    // Frost creeping in from window edges & corners
    b.strokeStyle = 'rgba(203, 224, 248, 0.52)';
    b.lineWidth = 2.2;
    b.strokeRect(wx + 0.7, wy + 0.7, ww - 1.4, wh - 1.4);
    b.restore();

    // Wooden window frame + muntins + sill
    b.strokeStyle = '#9a5b2e';
    b.lineWidth = 2.0;
    b.strokeRect(wx, wy, ww, wh);
    b.lineWidth = 1.2;
    b.beginPath();
    b.moveTo(wx + ww / 2, wy);
    b.lineTo(wx + ww / 2, wy + wh);
    b.moveTo(wx, wy + wh * 0.52);
    b.lineTo(wx + ww, wy + wh * 0.52);
    b.stroke();
    b.fillStyle = '#7c4722';
    b.fillRect(wx - 1.5, wy + wh, ww + 3, 2.2);

    // 2. Towering Richly Detailed & Swaying Christmas Tree on the Right (x = 29)
    const tx = 29;
    // Tree Trunk rooted firmly on floor
    b.fillStyle = '#78350f';
    b.fillRect(tx - 2.6, 23.0, 5.2, 7.0);
    b.fillStyle = '#92400e';
    b.fillRect(tx - 1.2, 23.0, 2.2, 7.0);

    // Subtle organic swaying bend from base to treetop
    const treeSwayBase = Math.sin(elapsed * 1.35) * (1.1 + audio.bass * 0.6);

    const tiers = [
      { topY: 6.5, botY: 24.0, halfW: 20.0, weight: 0.14, phase: 0.0 },
      { topY: -2.0, botY: 14.5, halfW: 16.8, weight: 0.34, phase: 0.35 },
      { topY: -10.5, botY: 5.0, halfW: 13.4, weight: 0.56, phase: 0.7 },
      { topY: -19.0, botY: -4.5, halfW: 9.8, weight: 0.78, phase: 1.05 },
      { topY: -28.0, botY: -13.5, halfW: 6.2, weight: 0.96, phase: 1.4 },
    ];

    for (const tier of tiers) {
      const swayTop = treeSwayBase * tier.weight + Math.sin(elapsed * 2.1 + tier.phase) * 0.25;
      const swayBot = treeSwayBase * (tier.weight * 0.65);
      const topX = tx + swayTop;
      const botX = tx + swayBot;

      const grad = b.createLinearGradient(
        botX - tier.halfW,
        tier.topY,
        botX + tier.halfW,
        tier.botY
      );
      grad.addColorStop(0, '#14532d');
      grad.addColorStop(0.45, '#22c55e');
      grad.addColorStop(1, '#166534');
      b.fillStyle = grad;

      // Scalloped evergreen boughs with 4 drooping pine lobes along bottom edge
      b.beginPath();
      b.moveTo(topX, tier.topY);
      b.quadraticCurveTo(
        botX - tier.halfW * 0.62,
        (tier.topY + tier.botY) * 0.55,
        botX - tier.halfW,
        tier.botY - 0.6
      );
      const lobes = 4;
      for (let l = 0; l < lobes; l++) {
        const lx0 = botX - tier.halfW + (l / lobes) * (tier.halfW * 2);
        const lx1 = botX - tier.halfW + ((l + 1) / lobes) * (tier.halfW * 2);
        const lmid = (lx0 + lx1) * 0.5;
        b.quadraticCurveTo(lmid, tier.botY + 1.8, lx1, tier.botY - 0.4);
      }
      b.quadraticCurveTo(
        botX + tier.halfW * 0.62,
        (tier.topY + tier.botY) * 0.55,
        topX,
        tier.topY
      );
      b.closePath();
      b.fill();

      // Frosty snow-kissed pine needle tips along lower bough edge
      b.strokeStyle = 'rgba(187, 247, 208, 0.55)';
      b.lineWidth = 0.75;
      b.beginPath();
      for (let l = 0; l < lobes; l++) {
        const lx0 = botX - tier.halfW + (l / lobes) * (tier.halfW * 2);
        const lx1 = botX - tier.halfW + ((l + 1) / lobes) * (tier.halfW * 2);
        const lmid = (lx0 + lx1) * 0.5;
        if (l === 0) b.moveTo(lx0, tier.botY - 0.4);
        b.quadraticCurveTo(lmid, tier.botY + 1.7, lx1, tier.botY - 0.4);
      }
      b.stroke();
    }

    // Draping golden tinsel garlands + blinking mini fairy bulbs across swaying tiers
    const treeBulbPalette = ['#fde047', '#fb7185', '#38bdf8', '#34d399', '#f472b6'];
    const garlandRows = [
      { y: -18.0, halfW: 4.5, weight: 0.85 },
      { y: -9.5, halfW: 8.2, weight: 0.65 },
      { y: -0.5, halfW: 11.8, weight: 0.46 },
      { y: 9.0, halfW: 15.0, weight: 0.28 },
      { y: 18.0, halfW: 17.5, weight: 0.16 },
    ];
    garlandRows.forEach((gr, rIdx) => {
      const gxCenter = tx + treeSwayBase * gr.weight;
      b.strokeStyle = '#fde047';
      b.lineWidth = 1.05;
      b.beginPath();
      b.moveTo(gxCenter - gr.halfW, gr.y - 1.4);
      b.quadraticCurveTo(gxCenter, gr.y + 3.2, gxCenter + gr.halfW, gr.y - 0.8);
      b.stroke();

      const bulbCount = 4 + rIdx;
      for (let k = 0; k < bulbCount; k++) {
        const t = (k + 0.5) / bulbCount;
        const bx = gxCenter - gr.halfW + t * gr.halfW * 2;
        const sag = 4 * t * (1 - t);
        const by = gr.y - 1.1 + sag * 2.4;
        const tw = 0.55 + 0.45 * Math.sin(elapsed * 4.0 + rIdx * 1.4 + k * 0.9);
        b.fillStyle = treeBulbPalette[(rIdx + k) % treeBulbPalette.length];
        b.globalAlpha = tw;
        b.beginPath();
        b.arc(bx, by, 1.05 + audio.treble * 0.45, 0, Math.PI * 2);
        b.fill();
      }
      b.globalAlpha = 1;
    });

    // Hanging Glossy Ornaments that swing gently like pendulums with the tree
    const ornaments: [number, number, number, string, number][] = [
      [25.5, -15.5, 1.7, '#ef4444', 0.82],
      [32.5, -10.5, 1.9, '#f59e0b', 0.72],
      [23.5, -4.0, 2.2, '#ec4899', 0.55],
      [33.5, 2.0, 2.3, '#ef4444', 0.42],
      [21.0, 8.5, 2.6, '#dc2626', 0.30],
      [30.0, 11.0, 2.1, '#38bdf8', 0.28],
      [36.5, 15.5, 2.7, '#ef4444', 0.20],
      [18.0, 17.5, 2.4, '#facc15', 0.16],
      [27.5, 19.5, 2.2, '#fb7185', 0.14],
    ];
    ornaments.forEach(([ox, oy, orad, ocol, weight], idx) => {
      const swayX = ox + treeSwayBase * weight;
      const swingAngle = Math.sin(elapsed * 2.3 + idx * 0.8) * 0.22;
      const hookLen = 1.3;
      const bx = swayX + Math.sin(swingAngle) * hookLen;
      const by = oy + Math.cos(swingAngle) * hookLen;

      // Golden hook string
      b.strokeStyle = '#fcd34d';
      b.lineWidth = 0.6;
      b.beginPath();
      b.moveTo(swayX, oy - 0.5);
      b.lineTo(bx, by);
      b.stroke();

      const r = orad * (1 + audio.bass * 0.14);
      b.fillStyle = ocol;
      b.beginPath();
      b.arc(bx, by, r, 0, Math.PI * 2);
      b.fill();
      // Glossy highlight
      b.fillStyle = '#fef2f2';
      b.beginPath();
      b.arc(bx - r * 0.34, by - r * 0.34, r * 0.34, 0, Math.PI * 2);
      b.fill();
    });

    // Radiant Swaying 5-Point Star + Cross Flare on Treetop
    const starX = tx + treeSwayBase * 1.0;
    const starY = -31.2;
    const starSize = 4.9 + audio.bass * 1.6;
    const starRot = Math.sin(elapsed * 1.35) * 0.14;

    b.save();
    b.translate(starX, starY);
    b.rotate(starRot);
    // Subtle cross-flare rays
    b.strokeStyle = 'rgba(254, 240, 138, 0.7)';
    b.lineWidth = 0.8;
    const rayLen = starSize * 1.35;
    b.beginPath();
    b.moveTo(-rayLen, 0);
    b.lineTo(rayLen, 0);
    b.moveTo(0, -rayLen);
    b.lineTo(0, rayLen);
    b.stroke();

    b.fillStyle = '#fef08a';
    b.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? starSize : starSize * 0.42;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) b.moveTo(sx, sy);
      else b.lineTo(sx, sy);
    }
    b.closePath();
    b.fill();
    b.restore();

    // 3. Detailed Wrapped Gift Boxes flanking floor
    const gifts: [number, number, number, number, string, string][] = [
      [-43, 20.5, 10.5, 9.5, '#b91c1c', '#fde047'],
      [-31, 22.5, 8.5, 7.5, '#047857', '#fef3c7'],
      [-21, 24.0, 7.0, 6.2, '#7c3aed', '#fde047'],
      [19, 22.0, 10.0, 8.8, '#be123c', '#fde68a'],
      [30.5, 23.0, 9.0, 7.8, '#065f46', '#fcd34d'],
      [41, 24.0, 7.5, 6.6, '#d97706', '#fef2f2'],
    ];
    for (const [gx, gy, gw, gh, gcol, rcol] of gifts) {
      b.fillStyle = gcol;
      b.fillRect(gx, gy, gw, gh);
      b.fillStyle = rcol;
      b.fillRect(gx + gw * 0.42, gy, gw * 0.16, gh);
      b.fillRect(gx, gy + gh * 0.38, gw, gh * 0.16);
      b.beginPath();
      b.arc(gx + gw * 0.38, gy - 0.8, 1.35, 0, Math.PI * 2);
      b.arc(gx + gw * 0.62, gy - 0.8, 1.35, 0, Math.PI * 2);
      b.fill();
    }
  }

  private paintInteractiveBauble(
    b: CanvasRenderingContext2D,
    dt: number,
    anchorX: number,
    anchorY: number,
    bx: number,
    by: number,
    audio: AudioSample
  ) {
    // Golden hanging thread from low Christmas tree branch
    b.strokeStyle = '#fde047';
    b.lineWidth = 0.85;
    b.beginPath();
    b.moveTo(anchorX, anchorY);
    b.lineTo(bx, by - 2.4);
    b.stroke();

    // Ornament cap
    b.fillStyle = '#facc15';
    b.fillRect(bx - 1.0, by - 3.0, 2.0, 1.1);

    // Glossy festive ruby-gold bauble
    const r = 2.6 + audio.bass * 0.35;
    const grad = b.createRadialGradient(bx - r * 0.35, by - r * 0.35, r * 0.2, bx, by, r);
    grad.addColorStop(0, '#fda4af');
    grad.addColorStop(0.45, '#e11d48');
    grad.addColorStop(1, '#881337');
    b.fillStyle = grad;
    b.beginPath();
    b.arc(bx, by, r, 0, Math.PI * 2);
    b.fill();

    // Decorative golden stripe across bauble
    b.strokeStyle = 'rgba(253, 224, 71, 0.85)';
    b.lineWidth = 0.65;
    b.beginPath();
    b.arc(bx, by, r * 0.72, -0.35, 0.9);
    b.stroke();

    // Crisp specular shine
    b.fillStyle = '#fff1f2';
    b.beginPath();
    b.arc(bx - r * 0.36, by - r * 0.36, r * 0.28, 0, Math.PI * 2);
    b.fill();

    // Contact sparkles when cat's paw bats the ornament
    for (const sp of this.batSparks) {
      if (sp.life >= 1) continue;
      sp.life += dt * 2.2;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 12 * dt;
      const a = Math.max(0, 1 - sp.life);
      b.fillStyle = `rgba(254, 240, 138, ${a})`;
      b.fillRect(sp.x - 0.45, sp.y - 0.45, 0.9, 0.9);
    }
  }

  private paintCuteCat(
    b: CanvasRenderingContext2D,
    elapsed: number,
    audio: AudioSample,
    swatExtend = 0,
    petPulse = 0,
    baubleX = 18.6,
    baubleY = 13.8
  ) {
    // Livelier rhythmic dance/bounce + lean + squash-stretch synced to time & music
    const beatPulse = audio.bass * 0.055;
    const bounceY = -Math.abs(Math.sin(elapsed * 2.8)) * (0.9 + audio.bass * 1.4);
    const lean = Math.sin(elapsed * 1.7) * 0.065;
    const sx = 1 + Math.sin(elapsed * 2.8) * 0.032 + beatPulse;
    const sy = 1 - Math.sin(elapsed * 2.8) * 0.028 + beatPulse * 0.6;

    // 1. Energetic Wagging & Curling Tail behind right hip
    b.save();
    b.translate(12, 26 + bounceY * 0.3);
    b.rotate(
      Math.sin(elapsed * 3.1) * (0.22 + petPulse * 0.18) +
        Math.sin(elapsed * 1.1) * 0.08
    );
    b.lineCap = 'round';
    b.strokeStyle = '#9ca3af';
    b.lineWidth = 4.6;
    b.beginPath();
    b.moveTo(0, 0);
    b.bezierCurveTo(10, 4, 15.5, -2, 10.5, -10.5);
    b.stroke();
    b.strokeStyle = '#475569';
    b.lineWidth = 1.6;
    b.beginPath();
    b.moveTo(6, 2.5);
    b.lineTo(7, -0.5);
    b.moveTo(11.5, -1);
    b.lineTo(13.5, -3);
    b.stroke();
    b.strokeStyle = '#f8fafc';
    b.lineWidth = 4.2;
    b.beginPath();
    b.moveTo(12.2, -5.8);
    b.lineTo(10.5, -10.5);
    b.stroke();
    b.restore();

    // 2. Sitting Pear Body with Tabby Stripes, Resting Paw & Waving Paw
    b.save();
    b.translate(0, 31 + bounceY * 0.45);
    b.transform(sx, 0, -lean, sy, 0, 0);
    b.translate(0, -31);

    b.beginPath();
    b.moveTo(-11, 0);
    b.bezierCurveTo(-15, 8, -18, 22, -14, 30.5);
    b.lineTo(14, 30.5);
    b.bezierCurveTo(18, 22, 15, 8, 11, 0);
    b.closePath();

    b.save();
    b.clip();
    b.fillStyle = '#bcc6d4';
    b.fillRect(-20, -2, 40, 36);

    b.strokeStyle = '#475569';
    b.lineWidth = 1.9;
    for (const syLine of [6, 12, 18, 24]) {
      b.beginPath();
      b.moveTo(-18, syLine - 2);
      b.quadraticCurveTo(-11, syLine, -7, syLine + 1.5);
      b.moveTo(18, syLine - 2);
      b.quadraticCurveTo(11, syLine, 7, syLine + 1.5);
      b.stroke();
    }

    b.fillStyle = '#f8fafc';
    b.beginPath();
    b.ellipse(0, 17, 7.8, 14.5, 0, 0, Math.PI * 2);
    b.fill();
    b.restore();

    b.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    b.lineWidth = 0.7;
    b.stroke();

    // Resting or Batting Right Paw! (reaches out to bat the hanging bauble)
    if (swatExtend > 0.04) {
      b.save();
      const draggingBauble = this.baubleDragX !== null && this.baubleDragY !== null;
      const reachX = draggingBauble ? Math.max(11.2, Math.min(22, baubleX - 1.8)) : 11.2 + swatExtend * 4.8;
      const reachY = draggingBauble ? Math.max(7, Math.min(25, baubleY + 2.2)) : 23.0 - swatExtend * 9.0;
      const pawAngle = 0.45 - swatExtend * 0.25;
      // Forearm reaching toward the bauble
      b.strokeStyle = '#cbd5e1';
      b.lineWidth = 4.2;
      b.lineCap = 'round';
      b.beginPath();
      b.moveTo(9.5, 16.0);
      b.lineTo(reachX, reachY);
      b.stroke();

      // Little paw & pink toe beans tapping the ornament
      b.translate(reachX, reachY);
      b.rotate(pawAngle);
      b.fillStyle = '#f1f5f9';
      b.beginPath();
      b.ellipse(0, 0, 3.0, 2.4, 0, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = '#f472b6';
      b.beginPath();
      b.arc(0.8, 0.2, 0.9, 0, Math.PI * 2);
      b.fill();
      b.restore();
    } else {
      // Resting right front paw on floor
      b.fillStyle = '#f1f5f9';
      b.beginPath();
      b.ellipse(7.5, 29.2, 3.6, 2.1, 0, 0, Math.PI * 2);
      b.fill();
    }

    // Colorful Christmas Fairy Lights draped across body
    b.strokeStyle = '#64748b';
    b.lineWidth = 0.85;
    b.beginPath();
    b.moveTo(-13, 8);
    b.bezierCurveTo(-5, 15, 6, 17, 14, 21);
    b.bezierCurveTo(6, 26, -6, 27, -13, 28);
    b.stroke();

    const bulbs: [number, number, string][] = [
      [-11, 10, '#fde047'],
      [-5, 14, '#fb7185'],
      [2, 16, '#34d399'],
      [9, 19, '#38bdf8'],
      [12, 23, '#f472b6'],
      [4, 26, '#fde047'],
      [-4, 27, '#34d399'],
      [-11, 28, '#fb7185'],
    ];
    bulbs.forEach(([bx, by, col], i) => {
      const on = 0.65 + 0.35 * Math.sin(elapsed * 3.8 + i * 0.9);
      b.fillStyle = col;
      b.globalAlpha = on;
      b.beginPath();
      b.arc(bx, by, 1.45 + audio.bass * 0.5, 0, Math.PI * 2);
      b.fill();
    });
    b.globalAlpha = 1;

    // Detailed Red Velvet Ribbon Bow under chin
    b.fillStyle = '#e11d48';
    b.beginPath();
    b.moveTo(0, 2);
    b.lineTo(-6.2, -1.0);
    b.lineTo(-6.2, 5.0);
    b.closePath();
    b.fill();
    b.beginPath();
    b.moveTo(0, 2);
    b.lineTo(6.2, -1.0);
    b.lineTo(6.2, 5.0);
    b.closePath();
    b.fill();
    // Bow inner highlight folds
    b.fillStyle = '#fb7185';
    b.beginPath();
    b.moveTo(-1.2, 2);
    b.lineTo(-4.6, 0.4);
    b.lineTo(-4.6, 2.2);
    b.closePath();
    b.fill();
    b.beginPath();
    b.moveTo(1.2, 2);
    b.lineTo(4.6, 0.4);
    b.lineTo(4.6, 2.2);
    b.closePath();
    b.fill();
    // Bow ribbon tails swaying slightly
    const tailSway = Math.sin(elapsed * 2.4) * 0.6;
    b.fillStyle = '#e11d48';
    b.beginPath();
    b.moveTo(-1, 2.5);
    b.lineTo(-3.6 + tailSway, 8.6);
    b.lineTo(-1.2 + tailSway, 8.6);
    b.closePath();
    b.fill();
    b.beginPath();
    b.moveTo(1, 2.5);
    b.lineTo(3.6 + tailSway, 8.6);
    b.lineTo(1.2 + tailSway, 8.6);
    b.closePath();
    b.fill();
    b.fillStyle = '#9f1239';
    b.beginPath();
    b.arc(0, 2, 1.9, 0, Math.PI * 2);
    b.fill();

    // Cheerfully Waving Paw with Pink Toe Beans!
    const pawWave = Math.sin(elapsed * 4.2) * (0.34 + audio.bass * 0.25);
    const pawBob = Math.cos(elapsed * 4.2) * 0.8;
    b.save();
    b.translate(-12.5, 13.5 + pawBob);
    b.rotate(-0.32 + pawWave);
    b.fillStyle = '#e2e8f0';
    b.beginPath();
    b.ellipse(0, -4.5, 3.8, 5.5, 0, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = '#f472b6';
    b.beginPath();
    b.arc(0, -4.4, 1.4, 0, Math.PI * 2);
    b.fill();
    for (const [tx, ty] of [
      [-1.7, -6.8],
      [0, -7.5],
      [1.7, -6.8],
    ]) {
      b.beginPath();
      b.arc(tx, ty, 0.75, 0, Math.PI * 2);
      b.fill();
    }
    b.restore();

    b.restore();

    // 3. Super Expressive Tilting Head (Ear Twitch, Looking Around/At Bauble, Wink, Singing Mouth)
    b.save();
    const headTilt =
      Math.sin(elapsed * 1.6) * 0.11 +
      Math.sin(elapsed * 0.55) * 0.05 +
      swatExtend * 0.09 +
      (this.baubleDragX !== null ? Math.max(-0.12, Math.min(0.16, (baubleX - 0) / 180)) : 0);
    b.translate(lean * -12 + swatExtend * 1.4, -10.5 + bounceY);
    b.rotate(headTilt);

    // Independent Ear Twitching!
    const earCycleL = elapsed % 4.3;
    const earTwitchL = earCycleL > 3.95 ? Math.sin((earCycleL - 3.95) * 32) * 0.16 : 0;
    const earCycleR = (elapsed + 1.9) % 5.1;
    const earTwitchR = earCycleR > 4.75 ? Math.sin((earCycleR - 4.75) * 32) * 0.16 : 0;

    for (const side of [-1, 1]) {
      const twitch = side === -1 ? earTwitchL : earTwitchR;
      b.save();
      b.translate(side * 9.5, -8.0);
      b.rotate(twitch);
      b.translate(-side * 9.5, 8.0);

      b.fillStyle = '#9ca3af';
      b.beginPath();
      b.moveTo(side * 5.5, -8.5);
      b.lineTo(side * 12.6, -18.8);
      b.lineTo(side * 15.2, -5.5);
      b.closePath();
      b.fill();

      b.fillStyle = '#f498ae';
      b.beginPath();
      b.moveTo(side * 7.2, -9.2);
      b.lineTo(side * 11.9, -15.8);
      b.lineTo(side * 13.2, -7.2);
      b.closePath();
      b.fill();

      // Fluffy white ear tuft
      b.fillStyle = '#f8fafc';
      b.beginPath();
      b.moveTo(side * 6.5, -8.5);
      b.lineTo(side * 8.6, -11.4);
      b.lineTo(side * 9.2, -8.2);
      b.closePath();
      b.fill();
      b.restore();
    }

    // Chubby Cat Head
    b.save();
    b.beginPath();
    b.ellipse(0, 0, 15.6, 11.9, 0, 0, Math.PI * 2);
    b.clip();

    b.fillStyle = '#cbd5e1';
    b.fillRect(-18, -14, 36, 28);

    // Forehead & cheek tabby stripes
    b.strokeStyle = '#475569';
    b.lineWidth = 1.6;
    for (const sxOff of [-4.8, 0, 4.8]) {
      b.beginPath();
      b.moveTo(sxOff, -12);
      b.lineTo(sxOff * 0.7, -6.5);
      b.stroke();
    }
    for (const side of [-1, 1]) {
      b.beginPath();
      b.moveTo(side * 15, -3);
      b.lineTo(side * 10, -2);
      b.moveTo(side * 15, 1);
      b.lineTo(side * 10, 1.5);
      b.stroke();
    }

    // Snowy white muzzle + bridge blaze
    b.fillStyle = '#f8fafc';
    b.beginPath();
    b.ellipse(0, 5.2, 8.6, 5.6, 0, 0, Math.PI * 2);
    b.fill();
    b.beginPath();
    b.ellipse(0, -1.5, 2.4, 5.6, 0, 0, Math.PI * 2);
    b.fill();

    // Rosy Blush Cheeks pulsing slightly with music
    b.fillStyle = `rgba(248, 148, 168, ${0.72 + audio.mid * 0.25})`;
    b.beginPath();
    b.ellipse(-9.4, 4.2, 3.1, 1.9, 0, 0, Math.PI * 2);
    b.ellipse(9.4, 4.2, 3.1, 1.9, 0, 0, Math.PI * 2);
    b.fill();
    b.restore();

    b.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    b.lineWidth = 0.6;
    b.beginPath();
    b.ellipse(0, 0, 15.6, 11.9, 0, 0, Math.PI * 2);
    b.stroke();

    // Expressive Eyes: Look around, Blink, Happy "^ ^", and Cute Wink!
    const blinkCycle = elapsed % 3.5;
    const isBlinking = blinkCycle > 3.33;
    const happyCycle = elapsed % 8.4;
    const isHappy = petPulse > 0 || (happyCycle > 5.8 && happyCycle < 7.2);
    const winkCycle = elapsed % 10.5;
    const isWinkingRight = !isHappy && !isBlinking && winkCycle > 8.2 && winkCycle < 9.1;
    const lookX = swatExtend > 0.15 ? 1.35 : Math.sin(elapsed * 0.9) * 0.75;

    for (const side of [-1, 1]) {
      const ex = side * 5.8;
      const ey = 0.2;
      const closedHappy = isHappy || (side === 1 && isWinkingRight);

      if (closedHappy) {
        b.strokeStyle = '#0f172a';
        b.lineWidth = 1.65;
        b.beginPath();
        b.arc(ex, ey + 1.5, 3.3, Math.PI * 1.15, Math.PI * 1.85);
        b.stroke();
      } else if (isBlinking) {
        b.strokeStyle = '#0f172a';
        b.lineWidth = 1.55;
        b.beginPath();
        b.moveTo(ex - 3.5, ey + 0.5);
        b.lineTo(ex + 3.5, ey + 0.5);
        b.stroke();
      } else {
        // Green iris ring
        b.fillStyle = '#22c55e';
        b.beginPath();
        b.arc(ex, ey, 3.85, 0, Math.PI * 2);
        b.fill();
        // Dark pupil shifting subtly as kitten looks around
        b.fillStyle = '#090d16';
        b.beginPath();
        b.arc(ex + lookX, ey - 0.15, 2.85, 0, Math.PI * 2);
        b.fill();
        // Cute upper eyelash flick
        b.strokeStyle = '#0f172a';
        b.lineWidth = 0.95;
        b.beginPath();
        b.moveTo(ex + side * 3.1, ey - 2.3);
        b.lineTo(ex + side * 4.2, ey - 3.3);
        b.stroke();
        // Dual sparkling white catchlights
        b.fillStyle = '#ffffff';
        b.beginPath();
        b.arc(ex + lookX - 1.0, ey - 1.2, 1.05, 0, Math.PI * 2);
        b.fill();
        b.beginPath();
        b.arc(ex + lookX + 1.0, ey + 1.0, 0.55, 0, Math.PI * 2);
        b.fill();
      }
    }

    // Tiny Pink Nose
    b.fillStyle = '#fb7185';
    b.beginPath();
    b.moveTo(-1.3, 4.2);
    b.lineTo(1.3, 4.2);
    b.lineTo(0, 5.8);
    b.closePath();
    b.fill();

    // Cute Mouth: opens into happy little singing/meowing "o" during Meow~ or strong bass!
    const isAudibleMeow = (audio.meowUntil ?? 0) > performance.now();
    const isMeowing = isAudibleMeow || isHappy || audio.bass > 0.62;
    if (isMeowing) {
      b.fillStyle = '#fb7185';
      b.beginPath();
      b.ellipse(0, 7.2, 1.5, 1.8, 0, 0, Math.PI * 2);
      b.fill();
    } else {
      b.strokeStyle = '#334155';
      b.lineWidth = 0.95;
      b.beginPath();
      b.arc(-1.4, 6.2, 1.4, 0.1, Math.PI * 0.95);
      b.stroke();
      b.beginPath();
      b.arc(1.4, 6.2, 1.4, 0.1, Math.PI * 0.95);
      b.stroke();
    }

    // Wiggling Whiskers
    const whiskerWiggle = Math.sin(elapsed * 3.4) * 0.45;
    b.strokeStyle = 'rgba(226, 232, 240, 0.75)';
    b.lineWidth = 0.72;
    for (const side of [-1, 1]) {
      b.beginPath();
      b.moveTo(side * 9.5, 3.0);
      b.lineTo(side * 18.8, 1.6 + whiskerWiggle);
      b.moveTo(side * 9.8, 4.6);
      b.lineTo(side * 19.2, 4.8 + whiskerWiggle * 0.6);
      b.moveTo(side * 9.2, 6.2);
      b.lineTo(side * 18.2, 7.8 - whiskerWiggle * 0.4);
      b.stroke();
    }

    b.restore();
  }

  private paintTracingComet(
    b: CanvasRenderingContext2D,
    dt: number,
    smoothTrace: number,
    audio: AudioSample,
    cornerX: number,
    cornerY: number
  ): { x: number; y: number; alpha: number } | null {
    const n = this.contour.length;
    const activeCount = Math.floor(smoothTrace * n);

    for (let i = 0; i < activeCount; i++) {
      const pt = this.contour[i];
      const dist = smoothTrace - i / n;
      const heat = Math.exp(-dist * 14);
      const alpha = Math.min(1, 0.45 + heat * 0.55);
      b.fillStyle = `rgba(253, 230, 170, ${alpha})`;
      b.fillRect(pt.x - 0.45, pt.y - 0.45, 0.9, 0.9);
    }

    if (this.seqTime > WAVE_START + 0.35) {
      return null;
    }

    let ox: number;
    let oy: number;
    let alpha = 1;

    if (this.seqTime <= TRACE_DURATION) {
      const idx = Math.min(n - 1, Math.floor(smoothTrace * (n - 1)));
      const pt = this.contour[idx];
      ox = pt.x;
      oy = pt.y;
    } else if (this.seqTime <= WAVE_START) {
      const flyT = (this.seqTime - TRACE_DURATION) / FLY_DURATION;
      const easeFly = flyT * flyT * (3 - 2 * flyT);
      const startPt = this.contour[0];
      ox = startPt.x + (cornerX - startPt.x) * easeFly;
      oy =
        startPt.y +
        (cornerY - startPt.y) * easeFly -
        Math.sin(easeFly * Math.PI) * 5.0;
    } else {
      ox = cornerX;
      oy = cornerY;
      alpha = Math.max(0, 1 - (this.seqTime - WAVE_START) / 0.35);
    }

    for (const s of this.sparks) {
      s.life += dt * 2.4;
      if (s.life >= 1) {
        s.life = 0;
        s.x = ox + (Math.random() - 0.5) * 1.4;
        s.y = oy + (Math.random() - 0.5) * 1.4;
        s.vx = (Math.random() - 0.5) * 9;
        s.vy = (Math.random() - 0.3) * 9;
      } else {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      const a = (1 - s.life) * alpha * 0.9;
      b.fillStyle = `rgba(254, 240, 138, ${a})`;
      b.fillRect(s.x - 0.4, s.y - 0.4, 0.8, 0.8);
    }

    b.fillStyle = `rgba(255, 251, 235, ${alpha})`;
    b.beginPath();
    b.arc(ox, oy, 1.9 + audio.bass * 0.5, 0, Math.PI * 2);
    b.fill();

    return { x: ox, y: oy, alpha };
  }
}
