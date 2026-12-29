import React from 'react';

const PETAL_CONFIGS = [
  {
    id: 'p1',
    x: '55%',
    y: '20%',
    size: 9,
    drift: '-10vw',
    fall: '113vh',
    duration: '23s',
    delay: '-4s',
    sway: '3.2vw',
    swayDuration: '3.7s',
    swayDelay: '-1.2s',
    spinFrom: '12deg',
    spinTo: '372deg',
    spinDuration: '8.5s',
    spinDelay: '-2s',
    opacity: 0.62,
    tone: 'rose',
    mobile: true
  },
  {
    id: 'p2',
    x: '46%',
    y: '8%',
    size: 8,
    drift: '-15vw',
    fall: '115vh',
    duration: '27s',
    delay: '-15s',
    sway: '4vw',
    swayDuration: '4.3s',
    swayDelay: '-2.1s',
    spinFrom: '40deg',
    spinTo: '400deg',
    spinDuration: '10.2s',
    spinDelay: '-4s',
    opacity: 0.54,
    tone: 'warm',
    mobile: true
  },
  {
    id: 'p3',
    x: '30%',
    y: '51%',
    size: 8,
    drift: '-6vw',
    fall: '110vh',
    duration: '20s',
    delay: '-8s',
    sway: '2.8vw',
    swayDuration: '3.1s',
    swayDelay: '-0.6s',
    spinFrom: '-25deg',
    spinTo: '335deg',
    spinDuration: '9.4s',
    spinDelay: '-1s',
    opacity: 0.58,
    tone: 'deep',
    mobile: false
  },
  {
    id: 'p4',
    x: '63%',
    y: '57%',
    size: 9,
    drift: '-9vw',
    fall: '111vh',
    duration: '24s',
    delay: '-19s',
    sway: '3.6vw',
    swayDuration: '4s',
    swayDelay: '-2.8s',
    spinFrom: '70deg',
    spinTo: '430deg',
    spinDuration: '11s',
    spinDelay: '-5s',
    opacity: 0.6,
    tone: 'rose',
    mobile: true
  },
  {
    id: 'p5',
    x: '70%',
    y: '61%',
    size: 8,
    drift: '-4vw',
    fall: '112vh',
    duration: '21s',
    delay: '-1s',
    sway: '2.4vw',
    swayDuration: '2.9s',
    swayDelay: '-1.7s',
    spinFrom: '-15deg',
    spinTo: '345deg',
    spinDuration: '8s',
    spinDelay: '-3s',
    opacity: 0.56,
    tone: 'soft',
    mobile: true
  },
  {
    id: 'p6',
    x: '90%',
    y: '18%',
    size: 10,
    drift: '-18vw',
    fall: '114vh',
    duration: '29s',
    delay: '-11s',
    sway: '4.4vw',
    swayDuration: '4.6s',
    swayDelay: '-0.9s',
    spinFrom: '0deg',
    spinTo: '360deg',
    spinDuration: '12s',
    spinDelay: '-6s',
    opacity: 0.66,
    tone: 'rose',
    mobile: true
  },
  {
    id: 'p7',
    x: '79%',
    y: '22%',
    size: 8,
    drift: '-13vw',
    fall: '109vh',
    duration: '22s',
    delay: '-6s',
    sway: '3vw',
    swayDuration: '3.5s',
    swayDelay: '-2.4s',
    spinFrom: '55deg',
    spinTo: '415deg',
    spinDuration: '9.8s',
    spinDelay: '-7s',
    opacity: 0.52,
    tone: 'warm',
    mobile: false
  },
  {
    id: 'p8',
    x: '39%',
    y: '34%',
    size: 9,
    drift: '-8vw',
    fall: '113vh',
    duration: '25s',
    delay: '-17s',
    sway: '3.8vw',
    swayDuration: '3.9s',
    swayDelay: '-0.4s',
    spinFrom: '-40deg',
    spinTo: '320deg',
    spinDuration: '10.6s',
    spinDelay: '-3.2s',
    opacity: 0.57,
    tone: 'soft',
    mobile: false
  },
  {
    id: 'p9',
    x: '44%',
    y: '45%',
    size: 7,
    drift: '-11vw',
    fall: '110vh',
    duration: '20.5s',
    delay: '-9s',
    sway: '3.4vw',
    swayDuration: '3.2s',
    swayDelay: '-1.9s',
    spinFrom: '20deg',
    spinTo: '380deg',
    spinDuration: '8.8s',
    spinDelay: '-4.5s',
    opacity: 0.54,
    tone: 'deep',
    mobile: true
  },
  {
    id: 'p10',
    x: '76%',
    y: '45%',
    size: 9,
    drift: '-7vw',
    fall: '115vh',
    duration: '26s',
    delay: '-13s',
    sway: '3.1vw',
    swayDuration: '4.1s',
    swayDelay: '-2.6s',
    spinFrom: '80deg',
    spinTo: '440deg',
    spinDuration: '11.4s',
    spinDelay: '-1.5s',
    opacity: 0.58,
    tone: 'warm',
    mobile: false
  },
  {
    id: 'p11',
    x: '58%',
    y: '25%',
    size: 8,
    drift: '-16vw',
    fall: '112vh',
    duration: '28s',
    delay: '-21s',
    sway: '4.2vw',
    swayDuration: '4.5s',
    swayDelay: '-3.1s',
    spinFrom: '-30deg',
    spinTo: '330deg',
    spinDuration: '10s',
    spinDelay: '-6.5s',
    opacity: 0.6,
    tone: 'soft',
    mobile: true
  },
  {
    id: 'p12',
    x: '54%',
    y: '13%',
    size: 7,
    drift: '-5vw',
    fall: '109vh',
    duration: '19s',
    delay: '-3s',
    sway: '2.6vw',
    swayDuration: '2.8s',
    swayDelay: '-1.1s',
    spinFrom: '30deg',
    spinTo: '390deg',
    spinDuration: '9s',
    spinDelay: '-2.8s',
    opacity: 0.5,
    tone: 'rose',
    mobile: false
  }
];

const PETAL_PATH =
  'M5 14C2.8 11.8 0.8 8.6 1.2 5.4C1.6 2.8 3.2 1.2 4.5 0.6L5 2.1L5.5 0.6C6.8 1.2 8.4 2.8 8.8 5.4C9.2 8.6 7.2 11.8 5 14Z';

const BLOSSOM_ANGLES = [0, 72, 144, 216, 288];

const Blossom = ({ x, y, scale = 1, rotate = 0, tone = 'soft' }) => (
  <g
    className={`sakura-blossom sakura-blossom--${tone}`}
    transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}
  >
    {BLOSSOM_ANGLES.map((angle) => (
      <ellipse
        key={angle}
        cx="0"
        cy="-6"
        rx="4.1"
        ry="6.1"
        transform={`rotate(${angle})`}
      />
    ))}
    <circle r="1.8" className="sakura-blossom-heart" />
  </g>
);

const StaticPetal = ({ x, y, rotate, scale, tone }) => (
  <g
    className={`sakura-static-petal sakura-petal-tone--${tone}`}
    transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}
  >
    <path d={PETAL_PATH} />
  </g>
);

const SakuraBackground = () => (
  <div className="sakura-bg" aria-hidden="true">
    <div className="sakura-scene">
      <svg
        className="sakura-tree"
        viewBox="0 0 600 480"
        fill="none"
        focusable="false"
        aria-hidden="true"
      >
        <g className="sakura-branches">
          <path
            className="sakura-branch sakura-branch--trunk"
            d="M604 2C592 32 584 58 568 82C552 106 530 120 510 140"
          />
          <path
            className="sakura-branch sakura-branch--main"
            d="M574 76C548 80 526 96 494 106C454 118 426 134 386 148C344 162 316 190 274 206C250 214 230 234 204 240"
          />
          <path
            className="sakura-branch sakura-branch--medium"
            d="M566 84C536 62 508 50 478 38C450 26 430 12 406 2"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M478 38C462 56 444 68 424 74"
          />
          <path
            className="sakura-branch sakura-branch--medium"
            d="M494 106C488 136 476 160 472 188C470 222 470 254 452 282C442 298 434 312 420 324"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M386 148C372 126 350 108 332 92C316 78 302 62 294 42"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M330 182C302 186 276 176 254 160C240 150 230 136 224 120"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M274 206C248 226 224 242 194 246"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M472 188C496 198 520 204 546 198"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M452 282C476 294 502 300 530 294"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M420 178C408 198 394 220 376 234"
          />
          <path
            className="sakura-branch sakura-branch--twig"
            d="M424 74C412 94 394 106 374 112"
          />
        </g>

        <g className="sakura-buds">
          <circle cx="400" cy="18" r="3" className="sakura-bud sakura-bud--soft" />
          <circle cx="378" cy="228" r="2.5" className="sakura-bud sakura-bud--warm" />
          <circle cx="438" cy="300" r="2.4" className="sakura-bud sakura-bud--soft" />
          <circle cx="516" cy="184" r="2.2" className="sakura-bud sakura-bud--warm" />
          <circle cx="270" cy="56" r="2.4" className="sakura-bud sakura-bud--soft" />
          <circle cx="210" cy="138" r="2.3" className="sakura-bud sakura-bud--warm" />
          <circle cx="176" cy="238" r="2.6" className="sakura-bud sakura-bud--soft" />
          <circle cx="538" cy="306" r="2.2" className="sakura-bud sakura-bud--warm" />
          <circle cx="360" cy="242" r="2.2" className="sakura-bud sakura-bud--soft" />
          <circle cx="456" cy="96" r="2.2" className="sakura-bud sakura-bud--warm" />
          <circle cx="320" cy="104" r="2.2" className="sakura-bud sakura-bud--soft" />
          <circle cx="246" cy="226" r="2.1" className="sakura-bud sakura-bud--warm" />
        </g>

        <g className="sakura-blossoms">
          <Blossom x={406} y={2} scale={0.9} rotate={12} tone="warm" />
          <Blossom x={424} y={74} scale={0.95} rotate={30} tone="soft" />
          <Blossom x={374} y={112} scale={0.8} rotate={8} tone="rose" />
          <Blossom x={294} y={42} scale={1} rotate={22} tone="soft" />
          <Blossom x={332} y={92} scale={0.72} rotate={45} tone="warm" />
          <Blossom x={224} y={120} scale={0.85} rotate={18} tone="soft" />
          <Blossom x={254} y={160} scale={0.7} rotate={36} tone="rose" />
          <Blossom x={194} y={246} scale={0.95} rotate={14} tone="warm" />
          <Blossom x={274} y={206} scale={0.72} rotate={50} tone="soft" />
          <Blossom x={420} y={324} scale={0.9} rotate={20} tone="soft" />
          <Blossom x={376} y={234} scale={0.8} rotate={40} tone="warm" />
          <Blossom x={530} y={294} scale={0.85} rotate={10} tone="rose" />
          <Blossom x={546} y={198} scale={0.78} rotate={28} tone="soft" />
          <Blossom x={510} y={140} scale={0.65} rotate={52} tone="warm" />
          <Blossom x={386} y={148} scale={0.65} rotate={16} tone="rose" />
        </g>

        <g className="sakura-static-petals">
          <StaticPetal x={340} y={150} rotate={35} scale={1.1} tone="rose" />
          <StaticPetal x={250} y={290} rotate={-30} scale={0.95} tone="warm" />
          <StaticPetal x={450} y={210} rotate={70} scale={1} tone="deep" />
          <StaticPetal x={180} y={320} rotate={15} scale={1} tone="soft" />
          <StaticPetal x={520} y={220} rotate={-50} scale={0.9} tone="rose" />
          <StaticPetal x={380} y={360} rotate={110} scale={1.1} tone="warm" />
        </g>
      </svg>

      <div className="sakura-petals">
        {PETAL_CONFIGS.map((petal) => (
          <span
            key={petal.id}
            data-petal={petal.id}
            className={`sakura-petal-track${petal.mobile ? '' : ' sakura-petal-track--optional'}`}
            style={{
              '--sakura-x': petal.x,
              '--sakura-y': petal.y,
              '--sakura-size': `${petal.size}px`,
              '--sakura-drift': petal.drift,
              '--sakura-fall': petal.fall,
              '--sakura-duration': petal.duration,
              '--sakura-delay': petal.delay,
              '--sakura-opacity': petal.opacity,
              '--sakura-sway': petal.sway,
              '--sakura-sway-duration': petal.swayDuration,
              '--sakura-sway-delay': petal.swayDelay,
              '--sakura-spin-from': petal.spinFrom,
              '--sakura-spin-to': petal.spinTo,
              '--sakura-spin-duration': petal.spinDuration,
              '--sakura-spin-delay': petal.spinDelay
            }}
          >
            <span className="sakura-petal-sway">
              <svg
                className={`sakura-petal sakura-petal--${petal.tone}`}
                viewBox="0 0 10 14"
                aria-hidden="true"
                focusable="false"
              >
                <path d={PETAL_PATH} />
              </svg>
            </span>
          </span>
        ))}
      </div>
    </div>
  </div>
);

export default SakuraBackground;
