import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import './StudioIntro.css';

// Traced from Hopomo_Studio_Logo.png (1536 x 1024 coordinates).
const MARK = {
  left: 'M368.8,529.8 335.2,548.8 327.8,552 325.5,554.2 319,595.5 318.5,603.5 320.2,610.2 322.2,613.8 326.5,617.8 331.8,620.5 340.5,621.2 348.2,618.5 354,613.2 357.5,607 365.8,556.5ZM373.5,344 364.5,345.2 359.8,348 354.2,353.5 351,361 337.8,450.5 353.2,460.5 377,449.2 390.8,361.8 389.8,356.5 385.8,350.2 381.2,346.5Z',
  right: 'M491.5,493.5 477,497.5 450,502.5 434.8,602.2 435,606.2 438.2,613.2 442.8,617.8 448.2,620.8 456.2,621.5 461,620.5 464.8,618.5 470.5,613.5 474.8,605 489.8,509.2ZM496.5,345 487.8,344 481,346 474,351.5 470.2,358 458.5,432 459.2,433 477.2,428.8 500.5,419.2 509.5,362.8 507.8,355.2 505.8,351.8 502.8,348.5Z',
  flow: 'M574.5,414.5 572,409.8 566.5,405 559.5,402.8 552.5,403.2 546,406.2 526.5,421.8 517.2,427.8 493,439.8 477.2,445 463.2,448.2 418.8,454 395.8,459 371.5,468.2 352.8,478.8 334.5,466 316.5,459 306.5,457 292.8,456.2 280.2,458 273.8,460 264.5,464 256,469.8 249,476.5 244,483.5 241,489.8 238.5,502 239,511.2 241,519.5 245,527.5 251.8,535.2 258.5,540.5 266.5,544.2 277.8,546.8 289.5,547 306,543.8 317,539.8 330,533.5 378,504.8 402,493.8 419.5,489 459.8,483.8 475.2,480.8 502.2,472.8 524.2,463.8 550.2,448.8 567.2,436 572.5,430.5 574.5,426.5 575.5,422.2ZM274.8,507.2 274.5,502.2 276.8,497.8 281.8,493.8 290.2,491 299.8,490.8 305.5,491.8 315,494.8 320,497.8 319.2,499.2 303.2,508 288.5,512.8 279.5,512 277.5,511Z',
};
const DIVIDER = 'M637.5,383.2 635.2,383.2 632.8,385.2 632.8,592.2 635,594.2 637.5,594 639.8,592.2 640,386.8 639.8,385.2Z';
// "Studio", one path per letter so each can move on its own. The i's dot is separate.
const LETTERS = [
  'M749.5,411 739.5,413 728.5,417.2 720.8,422.2 713.5,430 709,438 707.2,444.5 706.8,455.2 708,463.5 714.2,475.2 718.8,479.8 725.5,484.5 741.5,490.8 769.2,497.8 780.2,502.8 782.8,505.5 784.8,510.2 785,514.2 784,517.8 782,521 776.2,525.8 771.2,527.8 763.2,529 749.2,528 740.5,525 732.8,519 726.8,510 704.5,517 702.8,518.5 705,527 710,535 717,541.5 726.8,547.5 738.2,551.5 751.8,553.8 764.5,554 774.8,552.8 783,550.8 792.2,546.8 798.2,542.8 805.8,535.2 810.5,527 813.5,515 813.5,507.8 811.5,498.5 804.8,487.2 799.8,482.5 794.2,479 779.8,473 751.5,465.8 740.8,461.2 738,458.8 736,455.2 735.2,451.2 735.8,446.5 737.5,442.8 742,438.8 746,436.8 754.5,435 766.2,435.8 775.5,439.2 782,444.8 786,451.5 790.2,450.8 806.8,444.8 809.8,443 809.5,439.8 807.5,434.5 802.8,427.5 797.2,422 789,417 779,413.2 768.2,411Z',
  'M835.8,421.5 835,446.5 834.2,447.2 819.2,447.2 818.2,448 818,469 818.5,469.8 834.2,469.8 835,470.5 835,521.5 836,528.5 838.2,535 841.5,540.8 845.5,545 850,548.5 856.2,551.5 865.2,553.5 876.5,553.8 890.2,550.5 891.5,549.5 891.2,527.2 890.2,526.5 881,529 874.5,529 870.5,528 865.8,524.8 863,519.2 862.2,515.2 862.2,471.2 863.2,470 890.5,469.8 890.8,447.8 863,447.2 862.2,446.5 862,421.5Z',
  'M907.5,447.5 907.2,519.2 911,532.8 918.2,543.2 927.5,549.8 934.8,552.5 941.8,553.8 953.2,553.8 959,552.8 967,549.8 974.5,544.8 981.2,538.2 982.2,551.8 1007.8,551.5 1007.8,447.8 981,447.8 981,504.2 979.8,511.2 975,520.2 970.2,524.8 963.8,528 954,529 947.5,527.8 942,524.8 936.8,518.8 933.8,509.2 933.5,447.5Z',
  'M1132.5,408.2 1105.8,408.5 1105.2,458.5 1097.2,452 1090,448.2 1082.2,446 1069,445.2 1056.5,448 1049.2,451.2 1040.8,457.2 1032,467.2 1027.2,476.5 1024,486.5 1023,494.8 1024,512 1028,525.2 1033.2,534.2 1041.8,543.2 1048.2,547.8 1056.5,551.5 1064.8,553.5 1079.8,553.5 1087.2,551.8 1093.8,548.8 1100.5,543.8 1105.2,538.5 1106.2,538.5 1106.5,551 1107.2,551.8 1132.5,551.2ZM1076.5,469.8 1086,470.8 1091.2,472.8 1095.8,475.8 1102,482.8 1104.8,489.2 1106,495.5 1105,508 1101,517.2 1095.2,523.2 1091.2,526 1086.2,528 1080,529 1070.5,528 1061,523 1055,516 1050.8,504.2 1050.8,495 1051.8,490 1056,481.2 1065.5,473Z',
  'M1178.2,447.2 1153.2,447.5 1152.5,448.2 1152.2,534.2 1152.5,551.2 1153.2,551.8 1179,551.2 1179.2,466 1179,448Z',
  'M1245.8,445.2 1231.5,448 1223.8,451 1214.2,457 1205,466.2 1199,476.5 1196,485 1194.2,494.5 1194.2,505.2 1196,515.2 1201,527.5 1208,536.8 1214.2,542.5 1223.5,548.5 1231.5,551.5 1242.5,553.8 1254.2,553.8 1265,551.8 1275.5,547.5 1284.8,541.5 1291,535.2 1297.5,526 1301.8,516.2 1303.8,507.2 1304.2,495 1302.5,484.5 1298.8,474.5 1293.8,466.2 1285,457.5 1277.2,452 1268.2,448.2 1259,446ZM1245.2,470 1256.2,470.8 1262.5,473.2 1266,475.8 1272.8,483.5 1275.5,489.5 1277,495.8 1276,507.5 1271,518.2 1262.2,525.8 1251.8,529 1240.5,527.8 1235.5,525.8 1231.8,523 1225.8,516 1222.8,509.5 1221.8,504.8 1222,493.2 1224,486.5 1226.8,481.8 1234.2,474Z',
];
const DOT = 'M1163.5,402 1157.5,404.5 1153,408.5 1151,412.2 1150,419.8 1152.2,426.5 1155.5,430.2 1161.2,433.2 1169,433.5 1175,431.5 1179.8,427.2 1182.5,421 1182.5,415.2 1179.8,408.5 1176.2,405 1168.5,402Z';

// Brush strokes along each part's centre line. They mask the exact logo shapes.
const BRUSH = [
  { part: 'left', d: 'M375 340 L335 625', width: 62 },
  { part: 'right', d: 'M494 340 L452 625', width: 62 },
  { part: 'flow', d: 'M335 494 C318 480 305 476 290 478 C255 482 250 530 290 528 C330 528 355 485 420 473 C480 465 525 455 565 415', width: 70 },
] as const;

/** Grace period after the intro before the waiting state shows. */
const WAIT_AFTER_MS = 250;
/** Removes the overlay even if `transitionend` never fires. */
const REMOVE_FALLBACK_MS = 1200;

type Props = {
  /** True only once the editor has really finished initialising. */
  ready: boolean;
  error?: string;
  onRetry?: () => void;
  children: ReactNode;
};

export function StudioIntro({ ready, error, onRetry, children }: Props) {
  const id = useId().replace(/:/g, '');
  const [introDone, setIntroDone] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [gone, setGone] = useState(false);
  // Once the overlay is gone the editor stays visible, even if `ready` changes.
  const leaving = gone || (ready && introDone);

  useEffect(() => {
    if (!introDone || ready) return;
    const timer = setTimeout(() => setWaiting(true), WAIT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [introDone, ready]);

  useEffect(() => {
    if (!leaving || gone) return;
    const timer = setTimeout(() => setGone(true), REMOVE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [leaving, gone]);

  // A click or key press skips the rest of the intro if the editor is ready.
  useEffect(() => {
    if (!ready || introDone) return;
    const skip = () => setIntroDone(true);
    addEventListener('pointerdown', skip);
    addEventListener('keydown', skip);
    return () => {
      removeEventListener('pointerdown', skip);
      removeEventListener('keydown', skip);
    };
  }, [ready, introDone]);

  const shape = (part: 'left' | 'right' | 'flow') => (
    <path d={MARK[part]} fillRule="evenodd" />
  );

  // kind "draw" writes the logo on; kind "glint" is the light that runs while waiting.
  const masks = (kind: 'draw' | 'glint') =>
    BRUSH.map(({ part, d, width }) => (
      <mask key={kind + part} id={id + kind + part} maskUnits="userSpaceOnUse" x="0" y="0" width="1536" height="1024">
        <path className={`hs-${kind} hs-${kind}-${part}`} d={d} pathLength={1} strokeWidth={width} />
      </mask>
    ));

  const state = [
    'hs-intro',
    waiting && 'hs-waiting',
    leaving && 'hs-leaving',
    error && 'hs-failed',
  ].filter(Boolean).join(' ');

  return (
    <>
      <div className={leaving ? 'hs-editor' : 'hs-editor hs-hidden'} ref={(el) => { el?.toggleAttribute('inert', !leaving); }}>
        {children}
      </div>
      {!gone && (
        <div className={state} onTransitionEnd={(e) => e.target === e.currentTarget && setGone(true)}>
          <div className="hs-stage">
            <svg
              className="hs-lockup"
              viewBox="220 320 1100 320"
              role="img"
              aria-label={waiting && !error ? 'Loading Hopomo Studio' : 'Hopomo Studio'}
            >
              <defs>
                {masks('draw')}
                {masks('glint')}
                <clipPath id={id + 'clip'}><rect x="660" y="380" width="680" height="176" /></clipPath>
              </defs>

              <g className="hs-mark">
                <g className="hs-base">
                  {BRUSH.map(({ part }) => <g key={part} mask={`url(#${id}draw${part})`}>{shape(part)}</g>)}
                </g>
                <g className="hs-light">
                  {BRUSH.map(({ part }) => <g key={part} mask={`url(#${id}glint${part})`}>{shape(part)}</g>)}
                </g>
              </g>

              <g className="hs-name">
                <path className="hs-divider" d={DIVIDER} />
                <g clipPath={`url(#${id}clip)`}>
                  {LETTERS.map((d, i) => (
                    <path key={i} className="hs-letter" style={{ '--i': i } as CSSProperties} d={d} fillRule="evenodd" />
                  ))}
                </g>
                {/* The dot lands last, so its end marks the end of the intro. */}
                <path className="hs-dot" d={DOT} onAnimationEnd={() => setIntroDone(true)} />
              </g>
            </svg>
          </div>
          {error ? (
            <div className="hs-error" role="alert">
              <p>{error}</p>
              {onRetry && <button type="button" onClick={onRetry}>Try again</button>}
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}
