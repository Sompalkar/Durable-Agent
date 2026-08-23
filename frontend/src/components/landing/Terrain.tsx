/* ------------------------------------------------------------------ *
 * Terrain — the landing page's photography, drawn instead of shot.
 *
 * The reference this page is built against leans on sepia landscape photos.
 * Rather than ship stock imagery (and its licensing, its weight, and its
 * we've-all-seen-this-one quality), the same job is done with layered SVG:
 * a haze gradient, two or three ridgelines at decreasing lightness, and a
 * grain pass over the top.
 *
 * It costs a few kilobytes, scales to any viewport without a second asset,
 * and tints from one palette — so when the page's warmth is adjusted, the
 * scenery follows instead of clashing.
 *
 * Every variant is `aria-hidden`: it is atmosphere, never information.
 * ------------------------------------------------------------------ */

type Variant = "rocks" | "peaks" | "ridge" | "slab";

/**
 * Which surface the scenery is sitting on.
 *
 * `paper` bakes the landing page's cream values in. `app` fills from the
 * application's own tokens instead, so the same ridge follows the theme toggle
 * from warm dark to cream without a second component or a second palette.
 */
type Tone = "paper" | "app";

/** Stable per-variant gradient ids, so two Terrains on a page cannot collide. */
function ids(v: Variant) {
  return {
    sky: `t-${v}-sky`,
    far: `t-${v}-far`,
    mid: `t-${v}-mid`,
    near: `t-${v}-near`,
    water: `t-${v}-water`,
  };
}

export function Terrain({
  variant = "ridge",
  tone = "paper",
  className = "",
}: {
  variant?: Variant;
  tone?: Tone;
  className?: string;
}) {
  const id = ids(variant);

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {variant === "rocks" && <Rocks id={id} />}
      {variant === "peaks" && <Peaks id={id} />}
      {variant === "ridge" && <Ridge id={id} tone={tone} />}
      {variant === "slab" && <Slab id={id} />}
    </div>
  );
}

type Ids = ReturnType<typeof ids>;

/* ------------------------------------------------------------------ *
 * rocks — the hero. Angular shards along the base, one lone spire off
 * centre, everything dissolving upward into haze so the headline that sits
 * over it never has to fight a hard edge.
 * ------------------------------------------------------------------ */

function Rocks({ id }: { id: Ids }) {
  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1440 620"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
    >
      <defs>
        <linearGradient id={id.sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#faf5ec" />
          <stop offset="52%" stopColor="#f5ede0" />
          <stop offset="100%" stopColor="#eee3d1" />
        </linearGradient>
        <linearGradient id={id.far} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d9cdb8" />
          <stop offset="100%" stopColor="#cfc0a7" />
        </linearGradient>
        <linearGradient id={id.mid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b3a186" />
          <stop offset="100%" stopColor="#9c8969" />
        </linearGradient>
        <linearGradient id={id.near} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8a765a" />
          <stop offset="100%" stopColor="#6b5942" />
        </linearGradient>
      </defs>

      <rect width="1440" height="620" fill={`url(#${id.sky})`} />

      {/* The far ridge is deliberately low-contrast: it should register as
          distance, not as a shape you could describe. */}
      <path
        d="M0 470 L84 440 L150 459 L232 420 L300 450 L378 414 L452 448 L540 408 L618 446 L700 422 L790 454 L878 418 L960 452 L1046 416 L1130 450 L1216 422 L1300 456 L1372 430 L1440 458 L1440 620 L0 620 Z"
        fill={`url(#${id.far})`}
        opacity="0.65"
      />

      <path
        d="M0 548 L60 514 L112 530 L168 482 L214 508 L268 466 L322 502 L388 476 L440 514 L498 488 L556 524 L612 496 L668 530 L730 492 L792 526 L852 498 L916 532 L978 502 L1042 536 L1104 506 L1166 538 L1228 508 L1292 540 L1354 514 L1408 542 L1440 524 L1440 620 L0 620 Z"
        fill={`url(#${id.mid})`}
        opacity="0.7"
      />

      {/* The spire. One vertical incident in an otherwise horizontal field —
          placed off centre so it reads as landscape rather than as a logo. */}
      <path
        d="M652 620 L686 404 L704 462 L724 424 L758 620 Z"
        fill={`url(#${id.near})`}
        opacity="0.82"
      />

      <path
        d="M76 620 L128 468 L168 514 L200 450 L246 540 L288 496 L326 620 Z"
        fill={`url(#${id.near})`}
        opacity="0.9"
      />
      <path
        d="M1112 620 L1152 484 L1190 534 L1228 456 L1274 522 L1314 484 L1358 620 Z"
        fill={`url(#${id.near})`}
        opacity="0.9"
      />
      <path
        d="M330 620 L372 500 L410 546 L452 486 L496 560 L534 520 L566 620 Z"
        fill={`url(#${id.near})`}
        opacity="0.6"
      />
      <path
        d="M846 620 L890 512 L926 558 L968 496 L1010 566 L1046 528 L1078 620 Z"
        fill={`url(#${id.near})`}
        opacity="0.6"
      />

      {/* Haze pulled back over the lower third so the shards read as receding
          into light rather than as flat cut-outs. */}
      <rect
        y="330"
        width="1440"
        height="290"
        fill={`url(#${id.sky})`}
        opacity="0.28"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * peaks — the panel scenery. A range, a still lake mirroring it, and a
 * treeline in the near corner. Used behind dark glass, so it can afford
 * more contrast than the hero.
 * ------------------------------------------------------------------ */

function Peaks({ id }: { id: Ids }) {
  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1200 700"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      <defs>
        <linearGradient id={id.sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e8dcc6" />
          <stop offset="60%" stopColor="#dbcdb3" />
          <stop offset="100%" stopColor="#cbbb9d" />
        </linearGradient>
        <linearGradient id={id.far} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b9a684" />
          <stop offset="100%" stopColor="#a08c6c" />
        </linearGradient>
        <linearGradient id={id.mid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8d795b" />
          <stop offset="100%" stopColor="#6d5c44" />
        </linearGradient>
        <linearGradient id={id.water} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9c8b6e" />
          <stop offset="100%" stopColor="#75664e" />
        </linearGradient>
        <linearGradient id={id.near} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4a3e2e" />
          <stop offset="100%" stopColor="#332a1f" />
        </linearGradient>
      </defs>

      <rect width="1200" height="700" fill={`url(#${id.sky})`} />

      {/* Far range */}
      <path
        d="M0 372 L96 300 L164 340 L262 246 L338 314 L430 232 L520 320 L602 264 L688 336 L772 278 L862 342 L946 292 L1040 348 L1124 306 L1200 350 L1200 452 L0 452 Z"
        fill={`url(#${id.far})`}
        opacity="0.7"
      />

      {/* Principal massif */}
      <path
        d="M0 452 L118 384 L196 416 L306 316 L372 366 L466 288 L556 372 L640 330 L742 400 L836 348 L930 408 L1024 366 L1116 414 L1200 388 L1200 452 Z"
        fill={`url(#${id.mid})`}
      />

      {/* Waterline, then the range again — flipped, softened, and washed with
          the water gradient. A reflection is not a copy; it is a copy that has
          lost its contrast. */}
      <rect y="452" width="1200" height="248" fill={`url(#${id.water})`} />
      <g transform="translate(0,904) scale(1,-1)" opacity="0.26">
        <path
          d="M0 452 L118 384 L196 416 L306 316 L372 366 L466 288 L556 372 L640 330 L742 400 L836 348 L930 408 L1024 366 L1116 414 L1200 388 L1200 452 Z"
          fill={`url(#${id.mid})`}
        />
      </g>
      {[478, 512, 548, 592, 640].map((y, i) => (
        <rect
          key={y}
          x={-40 + i * 22}
          y={y}
          width="1280"
          height="1.5"
          fill="#e8dcc6"
          opacity={0.16 - i * 0.02}
        />
      ))}

      {/* Near treeline, one corner only, to give the frame a foreground. */}
      <path
        d="M0 700 L0 372 L16 400 L28 366 L44 404 L58 372 L74 414 L88 388 L104 430 L118 402 L132 448 L146 424 L158 470 L172 700 Z"
        fill={`url(#${id.near})`}
        opacity="0.92"
      />
      <path
        d="M1200 700 L1200 424 L1184 448 L1170 420 L1154 456 L1140 432 L1124 470 L1108 448 L1092 486 L1078 700 Z"
        fill={`url(#${id.near})`}
        opacity="0.8"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * ridge — a whisper. Sits behind whole sections at very low contrast so a
 * band of the page has weather in it without anything to look at.
 * ------------------------------------------------------------------ */

function Ridge({ id, tone = "paper" }: { id: Ids; tone?: Tone }) {
  /* On the app surface the ridge has to read on warm dark and on cream from the
     same markup, so it lifts off the theme's own surface steps rather than
     naming a colour. */
  // Front ridge, then the one behind it. The back ridge is the lighter of the
  // two in both themes, which is what reads as distance.
  const front = tone === "app" ? "var(--color-line-strong)" : "#cdc1a8";
  const back = tone === "app" ? "var(--color-hover)" : "#e6dcc8";

  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1440 400"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
    >
      <defs>
        <linearGradient id={id.far} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={front} stopOpacity="1" />
          <stop offset="100%" stopColor={front} stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id={id.mid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={back} stopOpacity="1" />
          <stop offset="100%" stopColor={back} stopOpacity="0.4" />
        </linearGradient>
      </defs>

      <path
        d="M0 236 L110 194 L190 220 L296 160 L380 202 L482 148 L580 206 L672 172 L780 218 L872 180 L976 224 L1072 186 L1178 226 L1272 192 L1368 230 L1440 208 L1440 400 L0 400 Z"
        fill={`url(#${id.mid})`}
      />
      <path
        d="M0 306 L96 278 L172 296 L268 254 L352 284 L448 246 L544 288 L640 262 L744 296 L840 268 L942 300 L1040 272 L1146 304 L1244 276 L1348 306 L1440 288 L1440 400 L0 400 Z"
        fill={`url(#${id.far})`}
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * slab — the footer's dark basalt band, with the wordmark cut across it.
 * ------------------------------------------------------------------ */

function Slab({ id }: { id: Ids }) {
  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1440 260"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
    >
      <defs>
        <linearGradient id={id.near} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4c4741" />
          <stop offset="100%" stopColor="#22201d" />
        </linearGradient>
        <linearGradient id={id.mid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6a635a" />
          <stop offset="100%" stopColor="#3b3731" />
        </linearGradient>
      </defs>

      <path
        d="M0 118 L58 84 L108 104 L172 66 L228 96 L296 60 L356 100 L420 72 L488 108 L548 78 L616 112 L682 82 L748 116 L814 86 L884 118 L948 90 L1018 122 L1084 94 L1152 124 L1218 96 L1286 126 L1352 100 L1414 128 L1440 112 L1440 260 L0 260 Z"
        fill={`url(#${id.mid})`}
      />
      <path
        d="M0 172 L64 146 L124 164 L190 132 L252 158 L320 128 L388 160 L452 138 L524 168 L590 142 L660 172 L728 148 L798 178 L866 152 L938 180 L1006 156 L1078 184 L1146 160 L1218 186 L1286 164 L1358 188 L1440 170 L1440 260 L0 260 Z"
        fill={`url(#${id.near})`}
      />
    </svg>
  );
}
