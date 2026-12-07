/**
 * El hilo conductor: tres trazos que salen de la p, la f y la i de «portfolio»
 * (StrokeWord role="start") con el MISMO grosor que su asta, recorren toda la
 * página y entran en la h, la b y la l de «hablemos» (role="end").
 *
 * Por el camino se enlazan de varias maneras, según lo que marque el HTML:
 *  - se trenzan bajo el hero y se destrenzan antes del final (automático);
 *  - [data-weave="over under over"]: atraviesan un elemento por delante o por
 *    detrás (un valor por carril, de izquierda a derecha);
 *  - [data-thread-loop="color"]: ese hilo hace bucles junto al elemento;
 *  - [data-thread-behind="color"]: ese hilo se mete por detrás de una
 *    rejilla y asoma por el hueco entre sus columnas;
 *  - [data-thread-stitch="color"]: ese hilo cose las tarjetas de la rejilla
 *    pasando por sus [data-stitch-hole].
 * Si un adorno no cabe (p. ej. en móvil), el hilo sigue recto por su carril.
 *
 * Hay dos capas: .threads (detrás del contenido) y .threads--front (delante).
 * Cada hilo se trocea en piezas según la capa; en los cruces, el que pasa por
 * encima va más arriba (z).
 *
 * Dibujo: cada pieza se revela con stroke-dashoffset ligado al scroll (Web
 * Animations + ScrollTimeline, sin JS por fotograma) y la punta va por el
 * 72 % de la pantalla. Lo que ya se ve al cargar se dibuja solo (intro).
 * Sin ScrollTimeline o con movimiento reducido, los hilos salen completos.
 */

type Dir = 'down' | 'up' | 'left' | 'right';
type Layer = 'back' | 'front';
type Piece = { d: string; layer: Layer; z: number };
type Letter = { color: string; name: string; left: number; right: number; tip: number };
type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

const SAMPLE = 400; // px a los que se rasteriza cada letra para medirla
const SVG_NS = 'http://www.w3.org/2000/svg';
/** Cuánto se mete cada trazo bajo su letra (la tapa): sin costuras */
const TUCK = 2;
/** La punta del trazo va por esta fracción de la altura de la pantalla */
const TIP = 0.72;
/** Scroll que consumen los adornos (bucles, idas y vueltas) por px de trazo */
const LAG = 0.35;
/** Paso de muestreo de los trazos para ligarlos al scroll (px) */
const STEP = 12;

const VEC: Record<Dir, [number, number]> = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

const f = (v: number) => (Math.round(v * 100) / 100).toString();

/**
 * Lápiz: avanza por la página y corta el trazo en piezas cada vez que cambia
 * de capa o de altura (z).
 */
class Pen {
  x: number;
  y: number;
  dir: Dir = 'down';
  private pieces: Piece[] = [];
  private d = '';
  private layer: Layer = 'back';
  private z = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.d = this.move();
  }

  private move() {
    return `M${f(this.x)} ${f(this.y)}`;
  }

  private flush() {
    if (this.d.length > this.move().length || this.d !== this.move()) {
      if (/[VHLCA]/.test(this.d)) this.pieces.push({ d: this.d, layer: this.layer, z: this.z });
    }
    this.d = this.move();
  }

  style(layer: Layer, z = 0) {
    if (layer !== this.layer || z !== this.z) {
      this.flush();
      this.layer = layer;
      this.z = z;
    }
    return this;
  }

  down(y: number) {
    if (y > this.y + 0.01) {
      this.d += `V${f(y)}`;
      this.y = y;
    }
    this.dir = 'down';
    return this;
  }

  hTo(x: number) {
    if (Math.abs(x - this.x) > 0.01) {
      this.d += `H${f(x)}`;
      this.dir = x > this.x ? 'right' : 'left';
      this.x = x;
    }
    return this;
  }

  /** Giro de 90° con radio r */
  turn(to: Dir, r: number) {
    const [ax, ay] = VEC[this.dir];
    const [bx, by] = VEC[to];
    const x = this.x + r * (ax + bx);
    const y = this.y + r * (ay + by);
    const sweep = ax * by - ay * bx > 0 ? 1 : 0;
    this.d += `A${f(r)} ${f(r)} 0 0 ${sweep} ${f(x)} ${f(y)}`;
    this.x = x;
    this.y = y;
    this.dir = to;
    return this;
  }

  /** Cambio de carril en S (sale y llega en vertical) */
  sTo(x: number, y: number) {
    const my = (this.y + y) / 2;
    this.d += `C${f(this.x)} ${f(my)} ${f(x)} ${f(my)} ${f(x)} ${f(y)}`;
    this.x = x;
    this.y = y;
    this.dir = 'down';
    return this;
  }

  /** Onda en horizontal (sale y llega en horizontal) */
  waveTo(x: number, y: number) {
    const mx = (this.x + x) / 2;
    this.d += `C${f(mx)} ${f(this.y)} ${f(mx)} ${f(y)} ${f(x)} ${f(y)}`;
    this.dir = x >= this.x ? 'right' : 'left';
    this.x = x;
    this.y = y;
    return this;
  }

  /**
   * Bucles de letra ligada (trocoide): baja, gira hacia `side` y se cruza
   * consigo mismo. Cada bucle avanza 2πb ≈ 2r hacia abajo.
   */
  loops(r: number, count: number, side: 1 | -1 = 1) {
    const b = r * 0.32;
    const x0 = this.x;
    const y0 = this.y;
    const steps = 40 * count;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2 * count;
      this.d += `L${f(x0 + side * r * (1 - Math.cos(t)))} ${f(y0 + b * t + r * Math.sin(t))}`;
    }
    this.x = x0;
    this.y = y0 + b * Math.PI * 2 * count;
    this.dir = 'down';
    return this;
  }

  finish() {
    this.flush();
    return this.pieces;
  }
}

const backLayer = document.querySelector<HTMLElement>('.threads:not(.threads--front)');
const frontLayer = document.querySelector<HTMLElement>('.threads--front');
const startWord = document.querySelector<HTMLElement>('[data-stroke-word="start"]');
const endWord = document.querySelector<HTMLElement>('[data-stroke-word="end"]');

if (backLayer && frontLayer && startWord && endWord) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const glyphCache = new Map<string, { left: number; right: number; tip: number } | null>();

  // ---------- Medición de las astas (canvas) ----------

  /**
   * Asta de la letra por el lado del trazo: abajo (salida) o arriba (llegada).
   * Busca la fila de tinta más extrema, muestrea 0,08 em hacia dentro (ya en
   * el asta) y recorre la columna central hasta la punta exacta.
   */
  const measureGlyph = (char: string, font: string, side: 'top' | 'bottom', stem?: string) => {
    if (!ctx) return null;
    const pad = Math.round(SAMPLE * 0.25);
    const base = Math.round(SAMPLE * 1.1);
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(char).width) + pad * 2;
    const h = Math.round(SAMPLE * 1.5);
    canvas.width = w; // cambiar el tamaño resetea el contexto
    canvas.height = h;
    ctx.font = font;
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(char, pad, base);

    const px = ctx.getImageData(0, 0, w, h).data;
    const ink = (x: number, y: number) => px[(y * w + x) * 4 + 3] > 127;
    const rowHasInk = (y: number) => {
      for (let x = 0; x < w; x++) if (ink(x, y)) return true;
      return false;
    };

    const step = side === 'bottom' ? 1 : -1;
    let edge = side === 'bottom' ? h - 1 : 0;
    while (edge >= 0 && edge < h && !rowHasInk(edge)) edge -= step;
    if (edge < 0 || edge >= h) return null;

    // Asta derecha (u, a…): se mide a media altura de x, donde ya está
    // separada de la barriga, y se baja por ella hasta la punta
    const right = side === 'bottom' && stem === 'right';
    const row = right ? base - Math.round(SAMPLE * 0.25) : edge - step * Math.round(SAMPLE * 0.08);
    const runs: [number, number][] = [];
    let open = -1;
    for (let x = 0; x <= w; x++) {
      if (x < w && ink(x, row)) {
        if (open < 0) open = x;
      } else if (open >= 0) {
        runs.push([open, x]);
        open = -1;
      }
    }
    if (!runs.length) return null;
    const [start, end] = right ? runs.at(-1)! : runs[0];

    const mid = Math.floor((start + end) / 2);
    let tip = row;
    while (tip + step >= 0 && tip + step < h && ink(mid, tip + step)) tip += step;
    return { left: start - pad, right: end - pad, tip: (side === 'bottom' ? tip + 1 : tip) - base };
  };

  /** Hijos con caja (los de display: contents se sustituyen por los suyos) */
  const kids = (el: Element): Element[] =>
    [...el.children].flatMap((c) => (getComputedStyle(c).display === 'contents' ? kids(c) : [c]));

  const readLetters = (word: HTMLElement, side: 'top' | 'bottom', origin: DOMRect) => {
    const probe = word.querySelector('.stroke-word__baseline');
    if (!probe) return null;
    const baseline = probe.getBoundingClientRect().top - origin.top;
    const letters: Letter[] = [];
    for (const el of word.querySelectorAll<HTMLElement>('[data-stroke]')) {
      const cs = getComputedStyle(el);
      const font = `${cs.fontStyle} ${cs.fontWeight} ${SAMPLE}px ${cs.fontFamily}`;
      const char = el.textContent ?? '';
      const key = `${side}|${font}|${char}|${el.dataset.stem ?? ''}`;
      if (!glyphCache.has(key)) glyphCache.set(key, measureGlyph(char, font, side, el.dataset.stem));
      const g = glyphCache.get(key);
      if (!g) return null;
      const scale = parseFloat(cs.fontSize) / SAMPLE;
      const x = el.getBoundingClientRect().left - origin.left;
      letters.push({
        name: el.dataset.stroke ?? '',
        color: `var(--color-${el.dataset.stroke})`,
        left: x + g.left * scale,
        right: x + g.right * scale,
        tip: baseline + g.tip * scale,
      });
    }
    return letters;
  };

  // ---------- Estado entre recolocaciones ----------
  const svgs = {
    back: document.createElementNS(SVG_NS, 'svg'),
    front: document.createElementNS(SVG_NS, 'svg'),
  };
  backLayer.append(svgs.back);
  frontLayer.append(svgs.front);
  for (const svg of Object.values(svgs)) svg.classList.add('threads__svg');

  let animations: Animation[] = [];
  let introPlayed = false;
  const motionOk = () => matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const ScrollTimelineCtor = (
    window as unknown as { ScrollTimeline?: new (o: { source: Element; axis: string }) => AnimationTimeline }
  ).ScrollTimeline;

  const place = () => {
    // ===== Lecturas =====
    const origin = backLayer.getBoundingClientRect();
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left - origin.left,
        right: r.right - origin.left,
        top: r.top - origin.top,
        bottom: r.bottom - origin.top,
        width: r.width,
        height: r.height,
      };
    };
    const from = readLetters(startWord, 'bottom', origin);
    const to = readLetters(endWord, 'top', origin);
    const gapRatio = parseFloat(getComputedStyle(backLayer).getPropertyValue('--stroke-gap')) || 0.32;
    if (!from || !to || from.length !== 3 || to.length !== 3) {
      backLayer.hidden = frontLayer.hidden = true;
      return;
    }

    // ===== Medidas base =====
    const widths = from.map((l) => l.right - l.left);
    const s = Math.max(...widths); // grosor del trazo (= asta)
    const d = s * (1 + gapRatio); // distancia entre ejes de carriles vecinos
    const R = s * 1.25; // curvas junto a las letras
    const r0 = s * 1.25; // curva interior en los giros del carril
    const h = d * 2.3; // altura de cada cruce de la trenza
    const centre = (l: Letter) => (l.left + l.right) / 2;
    // Los carriles empiezan donde empieza la tinta de la palabra (el borde
    // del carril, ver StrokeWord): ahí acaba la llegada en su primera letra
    const ws = getComputedStyle(startWord);
    const inkLeft =
      startWord.getBoundingClientRect().left -
      origin.left +
      (parseFloat(ws.getPropertyValue('--sw-lsb')) || 0) * parseFloat(ws.fontSize);
    // Si la primera letra con trazo está en el borde (la p de «portfolio»),
    // su asta ES el primer carril y baja recta
    const firstOnLane = from[0].left - inkLeft < s * 0.5;
    const lane0 = firstOnLane ? centre(from[0]) : inkLeft + s / 2;
    const laneX = (k: number) => lane0 + k * d;
    const laneR = (k: number) => r0 + (2 - k) * d;

    const threads = from.map((l, k) => ({
      name: l.name,
      color: l.color,
      w: widths[k],
      lane: k,
      pen: new Pen(centre(l), l.tip - TUCK),
    }));
    const byName = (name?: string) => threads.find((t) => t.name === name);
    const inLane = (k: number) => threads.find((t) => t.lane === k)!;

    // ===== 1. Salida: los tres trazos giran bajo la palabra, subrayándola,
    // y bajan por el carril. El de más a la izquierda gira el primero y va al
    // carril de fuera: así no se cruzan. =====
    const straight = threads.map((_, k) => k === 0 && firstOnLane);
    const firstTurn = Math.max(0, straight.indexOf(false));
    const startBase = Math.max(...from.filter((_, k) => !straight[k]).map((l) => l.tip));
    const laneIn = startBase + R + (2 - firstTurn) * d + laneR(2); // los tres ya en paralelo
    threads.forEach((t, k) => {
      if (straight[k]) return;
      const y = startBase + R + (k - firstTurn) * d;
      t.pen.down(y - R).turn('left', R).hTo(laneX(k) + laneR(k)).turn('down', laneR(k));
    });

    // ===== Trenza: tres cruces; el que va al centro pasa por encima =====
    const braid = (y0: number) => {
      ([
        [0, 1],
        [1, 2],
        [0, 1],
      ] as const).forEach(([a, b], i) => {
        const y = y0 + i * h;
        const ta = inLane(a);
        const tb = inLane(b);
        const over = a === 0 ? ta : tb;
        for (const t of [ta, tb]) {
          const target = t === ta ? b : a;
          t.pen.down(y).style('back', t === over ? 2 : 1).sTo(laneX(target), y + h).style('back');
        }
        ta.lane = b;
        tb.lane = a;
      });
    };
    braid(laneIn + d * 0.6);

    // ===== Adornos marcados en el HTML, de arriba abajo =====
    const steps: { y: number; run: () => void }[] = [];

    // Cintas: cada carril pasa por delante o por detrás. Pueden ir giradas
    // (propiedad rotate) y cruzarse: en cada altura manda la cinta de encima
    // (la última en el HTML), como pasaría con cintas de verdad.
    const weaves = [...document.querySelectorAll<HTMLElement>('[data-weave]')].map((el, order) => {
      const b = box(el);
      const angle = ((parseFloat(getComputedStyle(el).rotate) || 0) * Math.PI) / 180;
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      const half = el.offsetHeight / 2 / Math.cos(angle);
      const modes = (el.dataset.weave ?? '').split(/\s+/);
      return {
        order,
        modes,
        span: (x: number) => {
          const y = cy + (x - cx) * Math.tan(angle);
          return { top: y - half, bottom: y + half };
        },
      };
    });
    if (weaves.length) {
      steps.push({
        y: Math.min(...weaves.map((w) => w.span(laneX(1)).top)),
        run: () =>
          threads.forEach((t) => {
            const bands = weaves.map((w) => ({
              ...w.span(t.pen.x),
              over: w.modes[t.lane] === 'over',
              order: w.order,
            }));
            const ys = [...new Set(bands.flatMap((b) => [b.top, b.bottom]))].sort((p, q) => p - q);
            // Tramos entre bordes de cinta: libre, por delante o por detrás
            const segs = ys.slice(0, -1).map((y0, i) => {
              const mid = (y0 + ys[i + 1]) / 2;
              const top = bands
                .filter((b) => b.top <= mid && mid <= b.bottom)
                .sort((p, q) => q.order - p.order)[0];
              return { a: y0, b: ys[i + 1], kind: top ? (top.over ? 'front' : 'back') : 'free' };
            });
            // Lo de delante se alarga un poco hacia el hueco libre (o la mitad
            // del hueco si al otro lado hay otra cinta)
            const margin = s * 0.75;
            const fronts: [number, number][] = [];
            segs.forEach((seg, i) => {
              if (seg.kind !== 'front') return;
              const prev = segs[i - 1];
              const next = segs[i + 1];
              const before = !prev ? margin : prev.kind === 'free' ? Math.min(margin, (prev.b - prev.a) / 2) : 0;
              const after = !next ? margin : next.kind === 'free' ? Math.min(margin, (next.b - next.a) / 2) : 0;
              const last = fronts.at(-1);
              if (last && last[1] >= seg.a - before - 0.01) last[1] = seg.b + after;
              else fronts.push([seg.a - before, seg.b + after]);
            });
            for (const [y0, y1] of fronts) t.pen.down(y0).style('front').down(y1).style('back');
          }),
      });
    }

    // Bucles en el hueco entre el carril y el elemento
    for (const el of document.querySelectorAll<HTMLElement>('[data-thread-loop]')) {
      const t = byName(el.dataset.threadLoop);
      if (!t) continue;
      const b = box(el);
      steps.push({
        y: b.top,
        run: () => {
          const room = b.left - laneX(t.lane) - s * 0.75;
          const r = Math.min(s * 2, (room - t.w / 2) / 2);
          if (r < s * 1.3) return; // no cabe con aire: sigue recto
          const count = 2;
          const height = r * 0.32 * Math.PI * 2 * count;
          t.pen.down(b.top + b.height / 2 - height / 2).style('back', 3).loops(r, count).style('back');
        },
      });
    }

    // Por detrás de una rejilla: asoma por el hueco entre columnas
    for (const el of document.querySelectorAll<HTMLElement>('[data-thread-behind]')) {
      const t = byName(el.dataset.threadBehind);
      if (!t) continue;
      const items = kids(el).map(box);
      const pair = items.findIndex(
        (a, i) => items[i + 1] && items[i + 1].left > a.right + 1 && items[i + 1].top < a.bottom,
      );
      if (pair < 0) continue; // una sola columna: no hay hueco por el que asomar
      const gx = (items[pair].right + items[pair + 1].left) / 2;
      const b = box(el);
      const contentBottom = Math.max(b.bottom, ...items.map((i) => i.bottom));
      const prev = el.previousElementSibling ? box(el.previousElementSibling) : null;
      const section = el.closest('section');
      const above = prev ? b.top - prev.bottom : s * 3;
      const below = section ? Math.min(box(section).bottom - contentBottom, s * 6) : s * 3;
      steps.push({
        y: b.top - above / 2,
        run: () => {
          const r = Math.min(R, above / 2, below / 2);
          const x = laneX(t.lane);
          t.pen
            .down(b.top - above / 2 - r)
            .style('back', 2) // a la ida cruza los carriles por encima…
            .turn('right', r)
            .hTo(gx - r)
            .turn('down', r)
            .style('back')
            .down(contentBottom + below / 2 - r)
            .turn('left', r)
            .style('back', -1) // …y a la vuelta, por debajo
            .hTo(x + r)
            .turn('down', r)
            .style('back');
        },
      });
    }

    // Costura: por delante de cada tarjeta, entre sus dos agujeros
    for (const el of document.querySelectorAll<HTMLElement>('[data-thread-stitch]')) {
      const t = byName(el.dataset.threadStitch);
      if (!t) continue;
      const cards = kids(el).map((c) => ({
        box: box(c),
        holes: [...c.querySelectorAll('[data-stitch-hole]')].map((hole) => {
          const hb = box(hole);
          return { x: hb.left + hb.width / 2, y: hb.top + hb.height / 2 };
        }),
      }));
      if (!cards.length) continue;
      const firstTop = Math.min(...cards.map((c) => c.box.top));
      const row = cards
        .filter((c) => c.holes.length === 2 && c.box.top < firstTop + c.box.height / 2)
        .sort((a, b) => a.box.left - b.box.left);
      if (row.length < 2) continue; // en una sola columna no hay costura
      const holes = row.flatMap((c) => c.holes.sort((a, b) => a.x - b.x));
      const section = el.closest('section');
      const contentBottom = Math.max(...cards.map((c) => c.box.bottom));
      const below = section ? Math.min(box(section).bottom - contentBottom, s * 6) : s * 3;
      steps.push({
        y: holes[0].y,
        run: () => {
          const r = Math.min(R, below / 2);
          const x = laneX(t.lane);
          t.pen
            .down(holes[0].y - r)
            .style('back', 2)
            .turn('right', r)
            .hTo(row[0].box.left - s);
          holes.forEach((hole, i) => {
            // Entra por el primer agujero (por delante) y sale por el segundo
            t.pen.waveTo(hole.x, hole.y).style(i % 2 === 0 ? 'front' : 'back');
          });
          t.pen
            .hTo(holes.at(-1)!.x + r * 0.5)
            .turn('down', r)
            .down(contentBottom + below / 2 - r)
            .turn('left', r)
            .style('back', -1)
            .hTo(x + r)
            .turn('down', r)
            .style('back');
        },
      });
    }

    steps.sort((a, b) => a.y - b.y).forEach((step) => step.run());

    // ===== 2. Llegada: se destrenzan y entran en la h, la b y la l =====
    const endTop = Math.min(...to.map((l) => l.tip));
    const yTurnEnd = (k: number) => endTop - R - (k - 1) * d;
    const curveTop = yTurnEnd(2) - laneR(2);
    braid(curveTop - d * 0.6 - 3 * h);

    threads.forEach((t) => {
      const target = to[t.lane];
      const x = centre(target);
      if (t.lane === 0) {
        // Recto a la primera letra (si no cuadra al píxel, ligera S al final)
        if (Math.abs(x - t.pen.x) > 0.5) t.pen.down(target.tip - d * 2).sTo(x, target.tip + TUCK);
        else t.pen.down(target.tip + TUCK);
        return;
      }
      const Rk = laneR(t.lane);
      t.pen
        .down(yTurnEnd(t.lane) - Rk)
        .turn('right', Rk)
        .hTo(x - R)
        .turn('down', R)
        .down(target.tip + TUCK);
    });

    // ===== Escrituras =====
    animations.forEach((a) => a.cancel());
    animations = [];
    for (const svg of Object.values(svgs)) {
      svg.replaceChildren();
      svg.setAttribute('width', f(origin.width));
      svg.setAttribute('height', f(origin.height));
      svg.setAttribute('viewBox', `0 0 ${f(origin.width)} ${f(origin.height)}`);
    }

    type Built = { el: SVGPathElement; len: number; z: number; layer: Layer; w: number };
    const perThread = threads.map((t) =>
      t.pen.finish().map((p): Built => {
        const el = document.createElementNS(SVG_NS, 'path');
        el.classList.add('thread-path');
        el.setAttribute('d', p.d);
        el.style.setProperty('--c', t.color);
        el.style.strokeWidth = `${f(t.w)}px`;
        return { el, len: 0, z: p.z, layer: p.layer, w: t.w };
      }),
    );

    // Por capa y por altura: el que cruza por encima, después
    for (const layer of ['back', 'front'] as const) {
      perThread
        .flat()
        .filter((p) => p.layer === layer)
        .sort((a, b) => a.z - b.z)
        .forEach((p) => svgs[layer].append(p.el));
    }
    perThread.flat().forEach((p) => (p.len = p.el.getTotalLength()));

    backLayer.hidden = frontLayer.hidden = false;
    if (!motionOk() || !ScrollTimelineCtor) return; // trazos completos, sin animar

    // ===== Dibujo ligado al scroll =====
    const root = document.documentElement;
    const maxScroll = Math.max(1, root.scrollHeight - root.clientHeight);
    const tipLine = innerHeight * TIP;
    const timeline = new ScrollTimelineCtor({ source: root, axis: 'block' });
    const playIntro = !introPlayed;
    introPlayed = true;

    perThread.forEach((pieces, k) => {
      // Scroll al que se dibuja cada punto: cuando su altura llega a la línea
      // de la punta, pero los adornos consumen algo de scroll (LAG) para no
      // aparecer de golpe.
      type Sample = { piece: number; local: number; S: number };
      const samples: Sample[] = [];
      let S = 0;
      pieces.forEach((piece, i) => {
        const n = Math.max(1, Math.ceil(piece.len / STEP));
        for (let j = 0; j <= n; j++) {
          const local = (piece.len * j) / n;
          const { y } = piece.el.getPointAtLength(local);
          const ds = j === 0 ? 0 : piece.len / n;
          S = samples.length ? Math.max(S + LAG * ds, y - tipLine) : y - tipLine;
          samples.push({ piece: i, local, S });
        }
      });

      // Que el final se complete aunque la página no dé más de sí
      const lastS = samples.at(-1)!.S;
      if (lastS > maxScroll) {
        const k0 = Math.max(0, maxScroll - innerHeight * 0.6);
        for (const sm of samples) {
          if (sm.S > k0) sm.S = k0 + ((sm.S - k0) * (maxScroll - k0)) / (lastS - k0);
        }
      }

      // Lo que ya se ve sin hacer scroll
      const atZero = pieces.map((_, i) => {
        const own = samples.filter((sm) => sm.piece === i && sm.S <= 0);
        return own.length ? own.at(-1)!.local : 0;
      });
      const introLen = atZero.reduce((a, b) => a + b, 0);
      const speed = Math.max(700, introLen / 1.6); // px/s: todos acaban a la vez
      let cursor = 0;

      pieces.forEach((piece, i) => {
        const { el, len, w } = piece;
        // Guion del largo de la pieza y hueco de sobra: con la punta redonda,
        // «oculto» es desplazarlo un grosor más allá del inicio.
        const hidden = len + w;
        el.style.strokeDasharray = `${f(len)} ${f(len + w * 2)}`;
        el.style.strokeDashoffset = f(hidden);

        const own = samples.filter((sm) => sm.piece === i);
        const keyframes: Keyframe[] = [];
        const push = (offset: number, value: number) => {
          const o = Math.min(1, Math.max(0, offset));
          const last = keyframes.at(-1);
          if (last && Math.abs((last.offset as number) - o) < 1e-6) last.strokeDashoffset = f(value);
          else keyframes.push({ offset: o, strokeDashoffset: f(value) });
        };
        push(0, own[0].S <= 0 ? len - atZero[i] : hidden);
        if (own[0].S > 0) push(own[0].S / maxScroll, hidden);
        const stride = Math.max(1, Math.ceil(own.length / 80));
        own.forEach((sm, j) => {
          if (sm.S <= 0 || (j % stride && j !== own.length - 1)) return;
          push(sm.S / maxScroll, len - sm.local);
        });
        push(1, 0);
        animations.push(el.animate(keyframes, { timeline, fill: 'both', easing: 'linear' }));

        // Intro: se dibuja sola desde la letra hasta donde llega sin scroll.
        // Va después de la de scroll, así que manda mientras dura.
        if (playIntro && atZero[i] > 0) {
          animations.push(
            el.animate([{ strokeDashoffset: f(hidden) }, { strokeDashoffset: f(len - atZero[i]) }], {
              duration: (atZero[i] / speed) * 1000,
              delay: (0.35 + k * 0.12 + cursor / speed) * 1000,
              fill: 'backwards',
              easing: 'linear',
            }),
          );
        }
        cursor += atZero[i];
      });
    });
  };

  // Medimos con la fuente real ya cargada y volvemos a medir si algo cambia
  // de tamaño. Las capas son absolutas y recortadas: no cambian el body.
  let frame = 0;
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(place);
  };
  document.fonts.ready.then(() => {
    place();
    new ResizeObserver(schedule).observe(document.body);
  });
}
