import { sharedNow, syncClock } from './clock';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CONF_DOOR, confEntry, confExit, SHOP_ROOMS, TOWN_SHOPS, shopDoor, shopEntry, shopExit, shopStreet,
  BAND, MAT, matSeats, parseMatSeat, type Mat, type Put, LENT, GYM_DOOR, GYM_LOBBY_DOOR, GYM_FLOORS, GYM_RY, BEER, GOSSIP, beerAt, gossipAt, HOOPS, liftArrive, liftOf, roomAt,
  ACCESSORIES, ACC_LABEL, COLORS, ITEMS, SHOPS, SPECIES, SPECIES_COLORS, SPECIES_LABEL, STYLES, STYLE_LABEL, colorFor, fromLegacyLook,
  isSpecies, isStyle, EMOTES, OBSTACLES, QUICK_PHRASES, inZone, onPath, TREES, BENCHES,
  JOB_BOARD, jobDef, parseHomeSeat, TOWN, CIRCUIT, RACE, RACE_CARS, STREET_CARS, STREET_CAR_BY_ID, CAR_HALF, CARPARK, RACE_STOP, RACE_ARRIVE, FERRY_HOME, TRACK, onCircuit, raceGrid, trackAt, trackNearest,
  FURNITURE, FURN_SHOW, placeOk, footprint, type Placed, type FurnitureId,
  QUESTS, QUEST, type QuestId, ISLAND_EVENTS, eventOn, twMinute, EVENT_PAY, NIGHT_MARKET, ITEM_PRICE, GAME_FEE, PAY_AT_COUNTER, REPORT_REASONS, SPOTS, SPOT_REACH, WALK_RADIUS, ISLAND_RADIUS, VILLAGE, onVillage, onBridge, HOME_PLOTS, HOME_ROOM, HOME_H, homeEntry, homeExit, SEA_Y, shelfY, onDock, groundHeight, ridePose, spotOf,
  BOARD_COLORS, BOARD_SIZES, BOARDS, BOARD_BY_ID, TRAM, tramPoint, SCOOTERS, SPOT_BY_ID, SHRINE_OMIKUJI, SHRINE_PRAY, CASTLE_DOOR, HALL_DOOR, inHall,
  type Accessory, type Activity, type Species, type Spot, type Style,
  SWIM_R, swimmable, swanSpot, swanSeat, onJetty, jettyAt, SWAN_SCALE, inSwanLake, SWAN, SWAN_JETTY, shoreLocal, wfAt,
  LIB, GYM, CONF, MUAY, STAGE,
  EXCH, EXCH_RY, EXCH_DOOR, brokerRoom,
  STALLS, GATE, MUAY_RING, MUAY_DOOR, MUAY_RY, muayEntry, muayExit, LIB_DOOR, LIB_RY, libEntry, libExit, SWIMWEAR, SLIDE, WATERFUN, inPool, inReef, reefEntry, REEF_ROPE, DIVE_POINT, DOCK, dockAt,
} from '../shared/constants';
import { cleanName } from '../shared/filter';
import type { Parked, PublicPlayer, RaceState, ServerMsg, SwimState } from '../shared/protocol';
import { Band, CarRadio, Drums, Music, STATIONS, horn, type BandVolumes, SeaSound } from './audio';
import { Rhythm } from './rhythm';
import { SwanFleet } from './swans';
import { SkatePark } from './skatepark';
import { Minigame } from './minigame';
import { HoopGame } from './hoopgame';
import { waveHeight } from './sea';
import { isPart, SONG_BY_ID } from '../shared/songs';
import { Chick, labelCam, setFestiveWear } from './chick';
import { FONT, FX } from './fx';
import { Input } from './input';
import { Minimap } from './minimap';
import { Npcs, type Npc } from './npc';
import { Whiteboard } from './whiteboard';
import { Sky } from './sky';
import { buildTown, cameraBlockers, moveParked, setParked, shopRoomAt, townEvents } from './town';
import { vehicleModel } from './vehicles';
import { Baker, markDynamic } from './bake';
import { catchModel } from './catchmodels';
import { BITES, eatPlan, setLeft } from './eating';
import { SONGS } from '../shared/songs';
import { Village, type Owner } from './village';
import { Circuit, carModel, aiAt, aiFinish, AI_NAMES } from './race';
import { Errands } from './errands';
import { Fireworks } from './events';
import { playFlight, FLY_SLAM } from './intro';
import { Flyover } from './flyover';
import { MELODY, CHORDS, STEP } from './song';
import { Traffic, type Blocker } from './traffic';
import { SwimCourse, SWIM_AI_NAMES, swimAiAt, swimAiFinish, swimProgress, swimBoostAt } from './swimrace';
import { SWIM_RACE, SWIM_CPS, swimAt, swimSlot, swimCheckpoint, swimLocal } from '../shared/constants';
import { buildFurniture } from './furniture';
import { Juice } from './juice';
import { findFights, settleLater } from './zfight';
import { Hangouts } from './hangouts';
import { playGoldfish } from './goldfish-game';
import { account, deleteAccount, signOut } from './account';
import { BALLOON_PRIZES, balloonPrize, playBalloons } from './balloon-game';
import { FISH_NOTES, drawFish } from './fishart';
import { BLESSINGS, buildShrine, shrineLantern, shrineWindow, todaysFortune } from './shrine';
import { buildHall } from './hall';
import { buildTram, tramWait } from './tram';
import { Net } from './net';
import { buildWorld, carouselBulbs, kioskBulb, signLamp, spaCandle, lampGlass, lampPool, phoneGlass, stageBulbs, standProps, windowGlass } from './world';
import { nowShowing } from './films';
import { matModel } from './picnic';
import { buildItem, mouthPoint, placeOn } from './items';
import { Volley } from './volley';
import { buildFestival, currentFestival } from './festivals';
import { basketball, buildGym, gymInside, gymWindowNight } from './gym';
import { FISH, Fishing } from './fishing';
import { Reef, TREASURES } from './reef';
import { Clovers } from './clover';
import { Exchange } from './exchange';
import { tickClocks, hallSky } from './interiors';
import { buildExchange, exchangeClock, exchangeLights } from './exchangebldg';
import { Newspaper } from './newspaper';
import { ensureAt, needsBuild } from './lazy';
import { SEA_SLIDE, WaterFun, parkGlow, seaSlideCurve, slideCurve, slideRings } from './waterfun';
import { Library, libraryGlass } from './library';
import { FIGHTERS, MuayThai, buildMuayThai, inRing, loadRecord, muayLights } from './muaythai';
import { confInside, confStrip } from './conf';
import { Scenery } from './scenery';
import { Fireflies } from './fireflies';
import { BOOKS } from './books';
import { COURTS, TEAM_NAMES, ballAt, courtAt, courtSide, emptyVb, volleyMove } from '../shared/volley';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const canvas = $<HTMLCanvasElement>('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch || devicePixelRatio < 2 });
// A phone draws at 1.25× its CSS pixels, not its full 3×: the fill is what heats a phone up, and at
// arm's length 1.25 still looks sharp. If it still can't keep up (see `heat` in the loop), it drops
// further, one step at a time.
const PR_STEPS = isTouch ? [1.25, 1, 0.8] : [2];
let prStep = 0;
renderer.setPixelRatio(Math.min(devicePixelRatio, PR_STEPS[0]));
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = !isTouch;
renderer.shadowMap.type = isTouch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // the softer filter samples many more times: too much for a phone
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#cdeaff', 90, 230);
// near plane at 0.3 m (not 0.1): three times the depth precision, so faces that sit close
// together don't flicker against each other far away
const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 1000);
/** merges what never moves into a few big meshes, once the world has loaded (bake.ts) */
const baker = new Baker(scene as THREE.Scene);
// debug only: keep meshes separate, so the walk-through audit can see each object
const noBake = store.get('chick.debug', false) && new URLSearchParams(location.search).has('nobake');
let settled = false, settler: { tick(): void } | null = null;
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 4;
controls.maxDistance = 22;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minPolarAngle = Math.PI * 0.12;

const hemi = new THREE.HemisphereLight(0xffffff, 0xbfe3a8, 2.4);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6e8, 1.7);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
scene.add(sun, sun.target);

// the island is built a piece at a time, letting the page breathe in between (the creator answers
// your taps, the loading chick keeps hopping) instead of freezing until it's all done
// The page itself never zooms. iPhone Safari ignores user-scalable=no, so a pinch on a button or a
// panel used to zoom the whole page in, and with the game's canvas taking every touch after that,
// there was no way to zoom back out. Pinch gestures and multi-finger moves are stopped outright.
// The start card made compact when it doesn't fit the screen: Instagram's and LINE's browsers on
// Android blow all text up to the phone's font size setting, and the card ran off the top
{
  const fit = () => { const c = document.getElementById('start'); if (!c || c.hidden) return; c.classList.remove('tight'); if (c.scrollHeight > innerHeight - 24) c.classList.add('tight'); };
  addEventListener('resize', fit); requestAnimationFrame(fit); setTimeout(fit, 600); document.fonts?.ready.then(fit).catch(() => {});
}
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
const breathe = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0))); // (a frame drawn and your taps handled, then on)
await breathe();
const world = await buildWorld(scene);
await breathe();
const town = await buildTown(scene, world.colliders, world.glowPoints);
const village = new Village(scene, world.colliders, world.glowPoints); // (put up once the game's ready, below)
const swimCourse = new SwimCourse(scene as THREE.Scene, world.colliders); // (likewise)
const circuit = new Circuit(scene, world.colliders); // (the circuit itself is built on the first visit)
await breathe();
townEvents.onEnter = (id) => { if (id === 'store') drums.chime(); };
buildShrine(scene, world.colliders, world.glowPoints);
const hallRoom = buildHall(scene, world.colliders, world.glowPoints);
const tram = buildTram(scene, world.colliders);
const festival = currentFestival();
setFestiveWear(festival?.wear ?? null);
const festDeco = buildFestival(scene, festival, world.colliders, world.glowPoints);
const gym = buildGym(scene, world.colliders, world.glowPoints);
await breathe();
const fishing = new Fishing(scene, world.colliders, world.glowPoints);
const reef = new Reef(scene, world.colliders);
const waterfun = new WaterFun(scene, world.colliders);
await breathe();
// The island's big buildings are shells seen from outside (their insides are rooms elsewhere): the
// camera must never swing into one, where you'd see the walls' backs and trim hanging in the air.
// Each gets an invisible box of its footprint that the camera stops in front of (not in the scene:
// nothing draws it, nothing else sees it).
buildExchange(scene, world.colliders, world.glowPoints);
await breathe();
for (const [b, ry] of [[LIB, LIB_RY], [GYM, GYM_RY], [CONF, 0], [MUAY, MUAY_RY], [EXCH, EXCH_RY]] as const) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h + 2, b.d), new THREE.MeshBasicMaterial());
  box.position.set(b.x, (b.h + 2) / 2, b.z); box.rotation.y = ry; box.updateMatrixWorld(true);
  cameraBlockers.push(box);
}
const hangouts = new Hangouts(scene, world.colliders, world.glowPoints);
await breathe();
const skatePark = new SkatePark(scene, world.colliders, world.glowPoints);
const library = new Library(scene, world.colliders, world.glowPoints);
await breathe();
buildMuayThai(scene, world.colliders, world.glowPoints);
const muay = new MuayThai(scene, world.colliders);
const scenery = new Scenery(scene);
await breathe();
const fireflies = new Fireflies(scene);
/** sliding down the pool's water slide (just on this device; others see you whoosh along) */
let slideT = -1;
let slideSea = false; // the beach slide (else the pool's)
let wade: { t: number; from: THREE.Vector3 } | null = null;
let wadeSwim = false; // walking back out of the sea after the beach slide
/** In the sea: how deep the water is where you stand (with the wave passing), whether that is
 *  deep enough to swim, and the height to put a chick at: on the sand while wading, at the
 *  surface (riding the waves) while swimming. Null on land, on the pier and jetties, indoors. */
function seaStand(x: number, z: number, swimmingNow = false) {
  if (Math.hypot(x, z) <= ISLAND_RADIUS - 0.5 || roomAt(x, z) || groundHeight(x, z) > 0.05 || onDock(x, z, 0.1) || onJetty(x, z, 0.1) || onVillage(x, z, 0.1) || onCircuit(x, z, 10)) return null;
  const bed = shelfY(x, z), w = waveHeight(x, z, t, bed - SEA_Y), surface = SEA_Y + w.h, depth = surface - bed;
  if (depth < 0.05) return { depth: 0, swim: false, surface, crest: w.crest, shoal: w.shoal, y: bed }; // wet sand a wave has just left: stand on it
  const swim = depth > (swimmingNow ? 0.65 : 0.85); // a little give, so you don't flip between the two
  return { depth, swim, surface, crest: w.crest, shoal: w.shoal, y: swim ? surface + 0.07 : bed }; // as in the pool: the swimming pose sinks you to the neck below this
}
/** where to stand a chick: in the sea by the water, otherwise on the ground */
const standY = (x: number, z: number, swimmingNow = false) => seaStand(x, z, swimmingNow)?.y ?? groundHeight(x, z);
let inSea: ReturnType<typeof seaStand> = null, seaToast = 0;
/** the swan you steer is pedalling itself back to the jetty */
let swanHome = false;
const sky = new Sky(scene, hemi, sun);
sky.setGlowPoints(world.glowPoints);
{ // ?hour=19 shows the park at that time of day
  const h = Number(new URLSearchParams(location.search).get('hour'));
  if (new URLSearchParams(location.search).has('hour') && h >= 0 && h < 24) sky.override = h;
}
const fx = new FX(scene);
const juice = new Juice(scene);
const npcs = new Npcs(scene);
if (festival) npcs.festive = { greet: festival.greet, lines: festival.lines };
// net games: beach volleyball, badminton and table tennis, one Volley per court
const courts = new Map(Object.values(COURTS).map((def) => [def.id, new Volley(scene, world.colliders, def)]));
let vbJoin: { court: string; side: 0 | 1 } | null = null, vbPoke = 0;
const nearCourtOf = (c: Volley) => !!me && Math.hypot(me.x - c.def.x, me.z - c.def.z) < (c.def.id === 'volley' ? 30 : 16);
/** the court I'm playing on */
const myCourt = () => (me ? [...courts.values()].find((c) => c.sideOf(me!.id) !== null) ?? null : null);
for (const c of courts.values()) {
  const teamName = (s: import('../shared/volley').VbState, k: 0 | 1) => (s.teams[k].length ? TEAM_NAMES[k] : c.def.npc.name);
  c.onHitSound = () => { if (nearCourtOf(c)) drums.hit(c.def.ball === 'volley' ? 'kick' : 'hat', c.def.ball === 'volley' ? 0.35 : 0.6); };
  // each touch of the ball pops with a star; your own hits freeze a hair and nudge the camera
  c.onHit = (at, mine) => {
    if (!nearCourtOf(c)) return;
    juice.spark(at, c.def.ball === 'volley' ? 1.1 : 0.7);
    if (mine) { juice.hitStop(40); juice.shake(0.1); }
  };
  c.onPoint = (side, s) => {
    if (!nearCourtOf(c)) return;
    toast(`${teamName(s, side)}得分！ ${s.score[0]} : ${s.score[1]}`);
    drums.chime();
    // where it came down: a ring of light on the sand, the score popping up over the court
    const b = (c as unknown as { ball: THREE.Object3D }).ball.position;
    juice.ring(new THREE.Vector3(b.x, 0.05, b.z), '#ffd447', 2.2);
    fx.spawn(`${s.score[0]} : ${s.score[1]}`, '#ff8a3c', new THREE.Vector3(c.def.x, 3.2, c.def.z), new THREE.Vector3(0, 0.6, 0), 1.8, 1.4);
  };
  c.onWin = (side, s) => {
    if (!nearCourtOf(c)) return;
    toast(`🏆 ${teamName(s, side)}贏了！ ${s.score[0]} : ${s.score[1]}，等一下開始新的一局`, 4500);
    drums.bell();
  };
}
// one whiteboard per meeting room; the drawing sheet shows whichever you're standing at
const boards = new Map<string, Whiteboard>(BOARDS.map((b) => {
  const w = new Whiteboard();
  w.attach(world.whiteboards[b.id]);
  w.onStroke = (s) => net?.send({ t: 'stroke', b: b.id, ...s });
  return [b.id, w] as const;
}));
let boardId = 'm0', nearBoardId = 'm0';
const boardLoaded = new Set<string>(), boardAsked = new Map<string, number>();
function openBoard(id: string) {
  boardId = id;
  $('boardHost').replaceChildren(boards.get(id)!.canvas);
  $('boardPanel').querySelector('h2')!.textContent = `${BOARD_BY_ID[id].name}・白板`;
  openSheet('boardPanel');
}
const drums = new Drums();
const sea = new SeaSound(drums);
const music = new Music();
const band = new Band(drums);
// Phones pause a page's sound when you switch away (another app, a locked screen, a call) and don't
// start it again by themselves. Coming back, and on any touch or key after, the sound wakes up
// again (browsers only allow that from a touch, so the first tap does it).
const wakeAudio = () => { if (drums.ctx && drums.ctx.state !== 'running') drums.unlock(); };
for (const ev of ['pointerdown', 'touchend', 'keydown'] as const) addEventListener(ev, wakeAudio, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeAudio(); });
addEventListener('pageshow', wakeAudio);
// the swan pedal boats: steer your own; a knock against a boat or the jetty goes 咚 on the hull
const swans = new SwanFleet();
swans.onBump = (k, hit) => {
  const v = swans.pose(k);
  if (me && Math.hypot(v.x - me.x, v.z - me.z) < 18) drums.hit('kick', 0.15 + hit * 0.35);
  if (me && swanSpot(me.spot)?.k === k) navigator.vibrate?.(40);
};
/** whose boat is whose this frame: you or another player at the stick, or nobody */
function swanPilots() {
  return Array.from({ length: SWAN.boats }, (_, k) => {
    const id = `swan${k}`;
    if (me && me.activity === 'drive' && me.spot === id) return { x: me.x, z: me.z, ry: me.ry };
    for (const r of remotes.values()) if (r.p.a === 'drive' && r.p.spot === id && r.chick.root.visible) return { x: r.chick.root.position.x, z: r.chick.root.position.z, ry: r.chick.root.rotation.y };
    return null;
  });
}
// the band rhythm game: your hits sound at once; once a bar the others are told which notes you hit
const rhythm = new Rhythm();
rhythm.onStrike = (part, s, lane) => { band.strike(part, s, lane); me?.chick.strike(lane === 1 ? 1 : 0); };
rhythm.onGhost = (part, lane) => { band.ghost(part, lane); me?.chick.strike(lane); };
rhythm.onBar = (bar, m) => net?.send({ t: 'rh', bar, m });
rhythm.onPick = (song) => { drums.unlock(); net?.send({ t: 'rhs', song }); };
rhythm.onResult = (r) => net?.send({ t: 'rhr', ...r });
rhythm.onStopSong = () => net?.send({ t: 'rhx' });
rhythm.onTick = () => drums.hit('rim', 0.7);
rhythm.onCheer = (combo) => {
  // the crowd goes wild: confetti over the stage
  for (let k = 0; k < (combo >= 30 ? 14 : 8); k++) fx.spawn(['🎉', '✨', '♪', '★'][k % 4], ['#ffd447', '#ff6fae', '#5b8def', '#ff8a3c'][k % 4], new THREE.Vector3(STAGE.x + (Math.random() - 0.5) * 6, 3.2 + Math.random(), STAGE.z + (Math.random() - 0.5) * 6), new THREE.Vector3((Math.random() - 0.5) * 2, 1.5 + Math.random(), (Math.random() - 0.5) * 2), 1.6, 1.1);
  drums.chime();
};
/** a song begins on the band stage (someone picked it): everyone's band and lane follow it */
function bandSong(song: string, startMs: number, by?: string) {
  const s = SONG_BY_ID[song]; if (!s) return;
  band.startSong(s, startMs / 1000); rhythm.startSong(s, startMs / 1000);
  const who = by && by !== me?.id ? remotes.get(by)?.p.name : null;
  if (who && me && rhythm.active) toast(`${who} 選了《${s.name}》，跟著一起演奏吧 🎵`, 3000);
}
// another player's note sounding: their chick plays it at that moment
band.onNote = (part, inSec, lane) => {
  for (const r of remotes.values()) if (r.p.spot === part) setTimeout(() => r.chick.strike(lane), inSec * 1000);
};
const input = new Input($('joy'), $('knob'));
const minimap = new Minimap($<HTMLCanvasElement>('minimap'));

/** comfort mode (see 防暈 below), read early: the lens depends on it */
let comfort = store.get<boolean>('chick.comfort', matchMedia('(pointer: coarse)').matches);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  baseFov = (w < h ? 58 : 45) + (comfort ? 6 : 0); // (a wider view is easier on the stomach)
  camera.fov = baseFov; // the main loop widens it indoors
  camera.updateProjectionMatrix();
}
let baseFov = 45;
/** a wider lens indoors, so the whole room fits on screen */
const INDOOR_WIDE = 1.3;
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// Profile + character creator
// ---------------------------------------------------------------------------
interface Profile { name: string; species: Species; style: Style; color: string; acc: Accessory }
const saved = store.get<Partial<Profile> & { look?: string }>('chick.profile', {});
const profile: Profile = {
  name: saved.name ?? '', color: saved.color ?? COLORS[0], acc: saved.acc ?? 'none',
  ...(isSpecies(saved.species) && isStyle(saved.style) ? { species: saved.species, style: saved.style } : fromLegacyLook(saved.look)),
};
const guest = store.get<string>('chick.guest', '') || crypto.randomUUID();
store.set('chick.guest', guest);
// 小雞證券: the market and your account there (play money only)
// (testing only: shift the exchange's clock, and ask a local test server to trade at that time; a deployed server ignores it)
let exShift = 0;
const exchange = new Exchange({ guest, name: () => profile.name, signedIn: () => account.signedIn, toast: (t, ms) => toast(t, ms), now: () => sharedNow() + exShift, cheer: () => drums.chime(), at: () => (exShift ? (sharedNow() + exShift) * 1000 : undefined) });
// the 零用錢 chip top left: kept to the account the exchange last read (tap it to hear how to earn more)
setInterval(() => {
  const c = exchange.life, b = $('btnWallet');
  if (c === null) return;
  b.hidden = false;
  // more than before: the chip bounces and the difference floats up off it, counting up to the new sum
  const was = walletShown, now = Math.round(c);
  if (was !== null && now > was) {
    b.classList.remove('gain'); void b.offsetWidth; b.classList.add('gain');
    const f = document.createElement('span'); f.className = 'wallet-gain'; f.textContent = `+${(now - was).toLocaleString('en-US')}`; b.append(f); setTimeout(() => f.remove(), 1400);
    const t0 = performance.now(), step = () => { const u = Math.min(1, (performance.now() - t0) / 700); $('walletAmt').textContent = Math.round(was + (now - was) * (1 - (1 - u) ** 3)).toLocaleString('en-US'); if (u < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  } else { const t = now.toLocaleString('en-US'); if ($('walletAmt').textContent !== t) $('walletAmt').textContent = t; }
  walletShown = now;
}, 1000);
let walletShown: number | null = null;
$('btnWallet').addEventListener('click', () => toast('👛 零用錢：做每日任務 📋、跑腿 📦 賺，買家具用。股票的錢另外放在交易所的證券帳戶，兩邊不互通', 5200));
// blocking is done by the island (both ways, by player code): whoever you've blocked isn't sent to you

// signing in keeps your chick and progress on your account (see account.ts); playing works without
{
  const box = $('account');
  const render = () => {
    box.innerHTML = '';
    const p = account.providers;
    if (account.signedIn) {
      box.hidden = false;
      const s = document.createElement('p'); s.className = 'acc-in'; s.textContent = '✅ 已登入，小雞和遊戲進度會存在你的帳號'; box.append(s);
      const row = document.createElement('div'); row.className = 'acc-row'; box.append(row);
      button(row, '登出', () => void signOut(), 'acc-btn');
      button(row, '刪除帳號', () => { if (confirm('要刪除帳號和存在帳號裡的進度嗎？這支手機上的進度會保留。')) void deleteAccount(); }, 'acc-btn acc-del');
      return;
    }
    if (!p.google && !p.line && !p.dev) { box.hidden = true; return; }
    box.hidden = false;
    const s = document.createElement('p'); s.className = 'acc-why'; s.textContent = '登入後換手機也能接著玩（不登入也可以玩）'; box.append(s);
    const row = document.createElement('div'); row.className = 'acc-row'; box.append(row);
    const go = (name: string) => { location.href = `/api/auth/${name}/start`; };
    if (p.google) button(row, 'Google 登入', () => go('google'), 'acc-btn acc-google');
    if (p.line) button(row, 'LINE 登入', () => go('line'), 'acc-btn acc-line');
    if (p.dev) button(row, '測試登入', () => go('dev'), 'acc-btn');
    const note = document.createElement('small'); note.textContent = '只保存小雞外觀和遊戲紀錄，不會讀取你的 email 或姓名'; box.append(note);
  };
  render();
  const t = sessionStorage.getItem('chick.loginToast');
  if (t) { sessionStorage.removeItem('chick.loginToast'); setTimeout(() => toast(t === '1' ? '登入成功！進度已經存到帳號 🐥' : t === 'cancel' ? '已取消登入' : '登入沒有成功，請再試一次', 3500), 400); }
}

let preview: Chick | null = null;
let previewRy: number | null = null; // debug: hold the preview at one angle
const PREVIEW_POS = new THREE.Vector3(0, 0, 4.4);
function rebuildPreview() {
  if (!$('start').hidden) requestAnimationFrame(framePreview);
  preview?.dispose();
  preview = new Chick({ ...profile, name: profile.name || '小雞', isMe: true });
  preview.root.position.copy(PREVIEW_POS);
  scene.add(preview.root);
}

function pills<T extends string>(el: HTMLElement, values: readonly T[], label: (v: T, i: number) => string, get: () => T, set: (v: T) => void, swatch = false, after: () => void = rebuildPreview) {
  el.textContent = '';
  el.innerHTML = '';
  values.forEach((v, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `${el.id}-${i}`;
    if (swatch) { b.style.background = v; b.setAttribute('aria-label', label(v, i)); b.title = label(v, i); } else b.textContent = label(v, i);
    b.setAttribute('aria-pressed', String(get() === v));
    b.onclick = () => {
      set(v);
      el.querySelectorAll('button').forEach((x, j) => x.setAttribute('aria-pressed', String(values[j] === v)));
      after();
    };
    el.appendChild(b);
  });
}
profile.color = colorFor(profile.species, profile.color);
function renderColors() {
  const list = SPECIES_COLORS[profile.species];
  pills($('colorPick'), list.map(([c]) => c), (_v, i) => list[i][1], () => profile.color, (v) => (profile.color = v), true);
}
pills($('speciesPick'), SPECIES, (v) => SPECIES_LABEL[v], () => profile.species, (v) => {
  profile.species = v;
  profile.color = colorFor(v, profile.color);
  renderColors();
});
pills($('stylePick'), STYLES, (v) => STYLE_LABEL[v], () => profile.style, (v) => (profile.style = v));
renderColors();
pills($('accPick'), ACCESSORIES, (v) => ACC_LABEL[v], () => profile.acc, (v) => (profile.acc = v));
const nameInput = $<HTMLInputElement>('name');
// (typed while the game was still loading? keep what they typed)
if (nameInput.value.trim()) profile.name = nameInput.value; else nameInput.value = profile.name;
nameInput.addEventListener('change', () => { profile.name = nameInput.value; rebuildPreview(); });
rebuildPreview();
// ---- 雞TA's opening: a flight over the island, ending on the character screen's own camera ----
// (the first time on this device, or with ?intro; a tap skips it; the picture drawn a little
// coarser on a phone while it flies, so it doesn't heat up)
let flyFreeze: number | null = null; // (debug: hold the flight at a moment, to look at it)
let fly: { path: Flyover; t: number; view: { x: number; y: number; w: number; h: number } | null; waved: boolean } | null = null;
const _fp = new THREE.Vector3(), _fl = new THREE.Vector3();
function startFlight() {
  const q = new URLSearchParams(location.search);
  if (q.has('nointro') || (!q.has('intro') && store.get<boolean>('chick.flown', false)) || $('start').hidden) return;
  store.set('chick.flown', true);
  // where it ends: exactly where the character screen puts the camera
  framePreview();
  const endP = camera.position.clone(), endL = controls.target.clone(), v = camera.view;
  const view = v?.enabled ? { x: v.offsetX, y: v.offsetY, w: v.fullWidth, h: v.fullHeight } : null;
  camera.clearViewOffset();
  $('start').classList.add('fly-hide');
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // low over the sea from the south-east, up over the swim beach, across the night market, past
  // the Ferris wheel, round and down the main street to the chick on the plaza
  const path = new Flyover([
    { t: 0, p: V(112, 4, 185), look: V(62, 6, 112) },
    { t: 1.6, p: V(72, 7, 128), look: V(45, 2, 90) },
    { t: 3.0, p: V(72, 18, 46), look: V(57, 2, 0) },
    { t: 4.4, p: V(48, 24, -10), look: V(25, 9, -25) },
    { t: 5.6, p: V(16, 19, 36), look: V(0, 3, 12) },
    // (over the lamp posts and the signpost down the street, not through the trees)
    { t: 6.6, p: V(0, 7, 25), look: V(0, 1.4, PREVIEW_POS.z) },
    { t: 7.8, p: endP, look: endL },
  ]);
  fly = { path, t: 0, view, waved: false };
  if (isTouch) renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
  void playFlight(path.length, (from) => { if (fly) { fly.t = from; fly.waved = false; } }, () => { if (fly) fly.t = fly.path.length; }).then(() => {
    fly = null;
    if (isTouch) renderer.setPixelRatio(Math.min(devicePixelRatio, PR_STEPS[prStep]));
    $('start').classList.remove('fly-hide'); framePreview();
  });
}
function flyTick(dt: number) {
  const f = fly!; f.t = flyFreeze ?? Math.min(f.path.length, f.t + dt);
  f.path.at(f.t, _fp, _fl); camera.position.copy(_fp); controls.target.copy(_fl); camera.lookAt(_fl);
  // the last second: the picture slides across to where the character screen frames it
  const k = Math.max(0, Math.min(1, (f.t - (f.path.length - 1.2)) / 1.2)), e = k * k * (3 - 2 * k);
  if (f.view && e > 0) camera.setViewOffset(f.view.w, f.view.h, f.view.x * e, f.view.y * e, f.view.w, f.view.h); else camera.clearViewOffset();
  // and as the name comes down, the chick looks up and waves
  if (!f.waved && f.t >= FLY_SLAM && preview) { f.waved = true; preview.playEmote('wave'); }
}
function framePreview() {
  // Centre the chick in whatever space the creator panel leaves free: to its left on wide
  // screens, above it on phones. Measuring the panel copes with in-app browsers (LINE etc.)
  // whose toolbars make the page much shorter.
  if ($('start').hidden) return; // already in the park: never shift the game camera
  const W = innerWidth, H = innerHeight, r = $('start').getBoundingClientRect();
  const narrow = W <= 720;
  controls.target.set(0, 1.25, PREVIEW_POS.z);
  if (narrow) {
    const free = Math.max(110, r.top - 8);
    const dist = Math.min(22, Math.max(6.5, (3.6 * H) / free)); // keep the chick about 60% of the free height
    camera.position.set(0, 2.2, PREVIEW_POS.z + dist);
    camera.setViewOffset(W, H, 0, (H - free) / 2, W, H);
  } else {
    const free = Math.max(200, r.left - 16);
    camera.position.set(0, 2.4, PREVIEW_POS.z + 8);
    camera.setViewOffset(W, H, (W - free) / 2, 0, W, H);
  }
  camera.lookAt(controls.target);
}
framePreview();
requestAnimationFrame(framePreview); // again once fonts and layout have settled
addEventListener('resize', () => { if (preview) framePreview(); });
controls.enabled = false;

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
interface Remote { p: PublicPlayer; chick: Chick; tx: number; tz: number; try: number; lastMove: number }
const remotes = new Map<string, Remote>();
let me: { id: string; chick: Chick; x: number; z: number; ry: number; activity: Activity; spot: string | null; item: string | null } | null = null;
let net: Net | null = null;
let sips = 0;

function toast(text: string, ms = 2600) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout((t as unknown as { _t: number })._t);
  (t as unknown as { _t: number })._t = window.setTimeout(() => (t.hidden = true), ms);
}

function logChat(name: string | null, text: string) {
  const ol = $('chatLog');
  const li = document.createElement('li');
  if (name === null) { li.className = 'sys'; li.textContent = text; }
  else { const b = document.createElement('b'); b.textContent = name; li.append(b, document.createTextNode(text)); }
  ol.appendChild(li);
  while (ol.children.length > 6) ol.firstElementChild!.remove();
  setTimeout(() => li.classList.add('old'), 12000);
}

function islandLabel(island: string) {
  const n = island.match(/^island-(\d+)$/)?.[1];
  return n ? `第 ${n} 島` : island;
}
function updateBadge() {
  if (!net) return;
  $('islandBadge').textContent = `${islandLabel(net.island)} · ${remotes.size + 1} 位朋友`;
}

function addRemote(p: PublicPlayer) {
  if (remotes.has(p.id) || p.id === me?.id) return;
  const chick = new Chick({ species: p.species, style: p.style, color: p.color, acc: p.acc, name: p.name });
  chick.root.position.set(p.x, groundHeight(p.x, p.z), p.z);
  chick.root.rotation.y = p.ry;
  chick.activity = p.a;
  chick.setItem(p.item);
  chick.setWear(p.wear ?? null);
  chick.hitTarget.userData.playerId = p.id;
  if (p.sp) chick.setTag(`${p.name} 💍`);
  scene.add(chick.root);
  remotes.set(p.id, { p, chick, tx: p.x, tz: p.z, try: p.ry, lastMove: 0 });
  updateBadge();
}

function onMessage(m: ServerMsg) {
  switch (m.t) {
    case 'welcome': {
      if (m.now) syncClock(m.now);
      if (m.band) setTimeout(() => bandSong(m.band!.song, m.band!.start), 0); // a song already on stage
      for (const r of remotes.values()) r.chick.dispose();
      remotes.clear();
      const self = m.players.find((p) => p.id === m.id)!;
      if (!me) {
        preview?.dispose(); preview = null;
        const chick = new Chick({ ...profile, isMe: true });
        scene.add(chick.root);
        me = { id: m.id, chick, x: self.x, z: self.z, ry: self.ry, activity: 'idle', spot: null, item: null };
        mySpouse = self.sp ?? null; if (mySpouse) chick.setTag(`${profile.name} 💍`);
        // start just behind the chick so the castle is in view down the main street
        controls.target.set(self.x, 1.2, self.z);
        placeStartCamera(self.x, self.z, Math.atan2(self.x - GATE.x, self.z - GATE.z) + 0.15); // behind you, looking at the gate
        logChat(null, `歡迎來到小雞遊樂園！走近設施就能互動。`);
        if (!store.get<boolean>('chick.tips', false)) { setTimeout(showTips, 1200); tutSet(0); } // (the first time here: the tips, then the guide)
        if (festival) logChat(null, `${festival.greet} ${festival.name}限定佈置登場中！`);
      } else {
        // reconnected: keep our chick, take the new id and position
        Object.assign(me, { id: m.id, x: self.x, z: self.z, ry: self.ry, activity: 'idle', spot: null, item: null });
        me.chick.setWear(null);
        me.chick.activity = 'idle';
        me.chick.setItem(null);
      }
      for (const id of [...mats.keys()]) setMat(id, null);
      for (const c of courts.values()) c.setState(emptyVb());
      m.players.filter((p) => p.id !== m.id).forEach(addRemote);
      for (const p of m.players) if (p.mat) setMat(p.id, p.mat);
      for (const id of [...puts.keys()]) setPut(id, null);
      for (const p of m.players) if (p.put) setPut(p.id, p.put);
      for (const [id, p] of Object.entries(m.parked ?? {})) parkScooter(id, p);
      boardLoaded.clear(); boardAsked.clear();
      const url = new URL(location.href);
      url.searchParams.set('island', m.island);
      history.replaceState(null, '', url);
      updateBadge();
      refreshVillage();
      break;
    }
    case 'vb': courts.get(m.c)?.setState(m.s); break;
    case 'join': addRemote(m.p); if (m.p.mat) setMat(m.p.id, m.p.mat); if (m.p.put) setPut(m.p.id, m.p.put); break;
    case 'wedAsk': askWed(m.from, m.name, m.op); break;
    case 'frAsk': askFriend(m.from, m.name); break;
    case 'home': gotHome(m); break;
    case 'race': gotRace(m.r); break;
    case 'raceEnd': raceResults(m.results, m.best); break;
    case 'swim': gotSwim(m.r); break;
    case 'swimEnd': swimResults(m.results, m.best); break;
    case 'hm': { const r = remotes.get(m.id); if (r) r.p.hm = m.hm; break; }
    case 'look': {
      const r = remotes.get(m.id); if (!r) break;
      Object.assign(r.p, { species: m.species, style: m.style, color: m.color, acc: m.acc });
      r.chick = restyled(r.chick, { species: m.species, style: m.style, color: m.color, acc: m.acc, name: r.p.name }, r.p.sp ? `${r.p.name} 💍` : null);
      r.chick.hitTarget.userData.playerId = r.p.id;
      break;
    }
    case 'knock': askKnock(m.k, m.n); break;
    case 'knockOk': net?.send({ t: 'homeIn', k: m.k, n: m.n || visitWant?.n }); break;
    case 'knockNo': toast(`${m.n}現在不方便開門，晚點再來吧`, 3500); visitWant = null; break;
    case 'homeF': if (homeNow) { homeNow.f = m.f; village.setHome(m.f, homeNow.title); if ($('decorPanel').hidden === false) drawDecor(); } break;
    case 'homeOwn': if (homeNow) { homeNow.own = m.own; drawDecor(); } void exchange.refreshWallet(); toast('買好了！已經送到你在小雞村的家，放在儲藏室 📦', 3800); drums.chime(); break;
    case 'frNo': toast(`${m.name}現在還不想加好友`, 3000); break;
    case 'frNew': {
      toast(`🎉 你和 ${m.n} 成為好友了！到「⋯ → 👥 好友」就能私訊`, 4000); drums.chime();
      if (me) { const p = me.chick.root.position; juice.spark(new THREE.Vector3(p.x, 2.2, p.z), 1.2, '#ffe28a'); }
      if (!$('friendPanel').hidden && !dmWith) net?.send({ t: 'frList' });
      break;
    }
    case 'frList': friends = m.list; refreshVillage(); groups = m.groups ?? []; setUnread(m.list.reduce((n, f) => n + f.un, 0) + groups.reduce((n, g) => n + g.un, 0)); if (!$('friendPanel').hidden && !dmWith && !gpWith && !gpMaking) drawFriends(); break;
    case 'gm': gotGm(m); break;
    case 'gmHist': if (gpWith?.g === m.g) { gpWith = m; drawGroup(); } break;
    case 'gpUp': {
      toast(`👥 ${m.msg}`, 3500);
      if ($('friendPanel').hidden) break;
      if (gpWith?.g === m.g) { if (m.gone) openFriends(); else net?.send({ t: 'gmLoad', g: m.g }); }
      else if (!dmWith && !gpWith) openFriends();
      break;
    }
    case 'dm': gotDm(m); break;
    case 'dmHist': if (dmWith?.k === m.k) { dmLog = m.list; drawDm(); } break;
    case 'dmUnread': setUnread(m.n); toast(`💬 你有 ${m.n} 則新私訊，到「⋯ → 👥 好友」看看`, 4000); break;
    case 'wedNo': toast(m.op === 'marry' ? `${m.name}說還想再想想……💭` : `${m.name}還不想辦離婚`, 3000); break;
    case 'wed': wedded(m); break;
    case 'put': {
      const was = puts.get(m.id)?.put;
      setPut(m.id, m.put);
      if (me && m.id === me.id) {
        // put down: your hands are empty; picked back up: it's in your hand again, as eaten as it was
        if (m.put) { me.item = null; me.chick.setItem(null); sips = 0; }
        else if (was) { me.item = was.item; me.chick.setItem(was.item); sips = was.b; me.chick.setBites(was.b); }
        updateActionButton();
      }
      break;
    }
    case 'mat': {
      setMat(m.id, m.mat);
      if (m.id === me?.id) toast(m.mat ? '野餐墊鋪好了！朋友可以坐上來，一起分享野餐籃 🧺' : '野餐墊收起來了');
      break;
    }
    case 'leave': {
      const r = remotes.get(m.id);
      if (r) { r.chick.dispose(); remotes.delete(m.id); updateBadge(); }
      setMat(m.id, null); setPut(m.id, null);
      break;
    }
    case 'm': {
      const r = remotes.get(m.id);
      if (!r) break;
      // a long jump means they went through the castle door: snap instead of sliding over the sea
      if (Math.hypot(m.x - r.tx, m.z - r.tz) > 20) r.chick.root.position.set(m.x, 0, m.z);
      r.tx = m.x; r.tz = m.z; r.try = m.ry; r.lastMove = performance.now();
      if (r.p.a === 'ride') r.chick.blend = 0.9;
      if (r.p.spot?.startsWith('ringmt') && Math.hypot(m.x - inRing(m.x, m.z).x, m.z - inRing(m.x, m.z).z) < 0.05) { pvpBase.set(r.p.id, { x: m.x, z: m.z }); break; } // footwork in the ring
      if (r.p.a !== 'drive') { r.p.a = 'idle'; r.p.spot = null; r.chick.activity = 'idle'; } // walking gets you up
      break;
    }
    case 'a': {
      if (me && m.id === me.id) {
        // applied locally already; rides only learn their seat from the server
        if (m.a === 'ride' && me.activity === 'ride') { me.spot = m.spot; me.chick.blend = 0.9; }
        // into a race car (or out of one) is the race's doing: the server says when
        if (m.spot?.startsWith('car:') || (me.spot?.startsWith('car:') && m.a === 'idle')) { me.activity = m.a; me.spot = m.spot; me.chick.activity = m.a; carV = 0; if (m.a === 'idle') { me.chick.root.position.y = 0; } }
        break;
      }
      const r = remotes.get(m.id);
      if (!r) break;
      if ((m.a === 'ride') !== (r.p.a === 'ride')) r.chick.blend = 0.9;
      if (m.a !== r.p.a || m.spot !== r.p.spot) r.chick.fight = null;
      r.p.a = m.a; r.p.spot = m.spot; r.chick.activity = m.a;
      r.tx = m.x; r.tz = m.z; r.try = m.ry;
      break;
    }
    case 'mt': onRingMsg(m); break;
    case 'gift': {
      // someone handed someone else what they were holding: hearts between them, and a word for the two of them
      const who = (pid: string) => (me && pid === me.id ? me.chick : remotes.get(pid)?.chick);
      const a = who(m.from), b2 = who(m.to), label = ITEMS[m.item]?.label ?? '';
      if (a && b2) for (let k = 0; k < 6; k++) { const pa = a.root.position, pb = b2.root.position; fx.spawn(k % 2 ? '🎁' : '♥', '#ff6f91', new THREE.Vector3(pa.x + (pb.x - pa.x) * (k / 6), 2.2, pa.z + (pb.z - pa.z) * (k / 6)), new THREE.Vector3(0, 0.8, 0), 1.4, 0.8); }
      if (me && m.to === me.id) { const from = remotes.get(m.from)?.p.name ?? '朋友'; me.item = m.item; me.chick.setItem(m.item); sips = 0; unpaid = null; toast(`${from} 送你「${label}」🎁 按「${USE_LABEL[ITEMS[m.item]?.kind ?? 'food']}」`, 3500); drums.chime(); }
      if (me && m.from === me.id) { const to = remotes.get(m.to)?.p.name ?? '朋友'; me.item = null; me.chick.setItem(null); toast(`把「${label}」送給 ${to} 了 💛`, 2500); }
      break;
    }
    case 'i': {
      if (me && m.id === me.id) break;
      const r = remotes.get(m.id);
      if (r) { r.p.item = m.item; r.chick.setItem(m.item); }
      break;
    }
    case 'rhs': bandSong(m.song, m.start, m.by); break;
    case 'blocks': {
      const blockList = m.list, box = $('blockList');
      box.innerHTML = blockList.length ? '' : '<p class="muted">還沒有封鎖任何人</p>';
      for (const b of [...blockList].reverse()) {
        const row = document.createElement('div'); row.className = 'block-row';
        row.innerHTML = `<span><b></b><small>${new Date(b.at).toLocaleDateString('zh-TW')} 封鎖</small></span>`;
        row.querySelector('b')!.textContent = b.n || '（沒有名字）';
        const un = document.createElement('button'); un.className = 'chip'; un.textContent = '解除';
        un.onclick = () => { un.disabled = true; net?.send({ t: 'unblock', k: b.k }); toast(`已解除封鎖「${b.n}」`); };
        row.append(un); box.append(row);
      }
      break;
    }
    case 'rhx': {
      band.stopSong(); rhythm.endSong();
      const who = m.by !== me?.id ? remotes.get(m.by)?.p.name : null;
      if (rhythm.active) toast(who ? `${who} 結束了這首歌，可以再選一首 🎵` : '這首結束了，可以再選一首 🎵', 2500);
      break;
    }
    case 'mgr': {
      // someone finished a mini-game: if it's the one you've just played, near you, they join your results
      const r = remotes.get(m.id);
      if (r && me && Math.hypot(r.chick.root.position.x - me.x, r.chick.root.position.z - me.z) < 25) mg.addNearby(m.game, { name: r.p.name, score: m.score, rank: m.rank });
      break;
    }
    case 'rhr': {
      if (me && m.id === me.id) break;
      const r = remotes.get(m.id);
      if (r) rhythm.addResult({ name: r.p.name, part: m.part ?? '', score: m.score, rank: m.rank, combo: m.combo });
      break;
    }
    case 'rh': {
      const r = remotes.get(m.id);
      if (r && isPart(r.p.spot)) band.feed(r.p.spot, m.bar, m.m);
      break;
    }
    case 'e': {
      if (me && m.id === me.id) break;
      const r = remotes.get(m.id);
      if (r) {
        if ((m.e === 'shoot' || m.e === 'swish') && r.p.spot?.startsWith('hoop')) throwBall(r.chick, r.p.spot, m.e === 'swish');
        else if (m.e === 'catch') { const f = FISH.find((x) => x.id === m.k); if (f) startCatch(r.chick, r.p.spot, f, false); else { r.chick.playEmote('catch'); const p = r.chick.root.position; fx.spawn('🐟', '#5b8def', new THREE.Vector3(p.x, 2.6, p.z), new THREE.Vector3(0, 1.2, 0), 1.4, 1.2); } }
        else if (m.e === 'horn') { const p = r.chick.root.position, d = me ? Math.hypot(p.x - me.x, p.z - me.z) : 99; horn(drums, Math.max(0, 1 - d / 40)); }
        else r.chick.playEmote(m.e);
      }
      break;
    }
    case 'c': {
      // whoever is at the conference podium has their words shown under the slides
      const speaker = me && m.id === me.id ? (me.spot === 'podium' ? profile.name : null) : (remotes.get(m.id)?.p.spot === 'podium' ? remotes.get(m.id)!.p.name : null);
      if (speaker) world.conf.setCaption(speaker, m.text);
      if (me && m.id === me.id) { me.chick.say(m.text); logChat(profile.name, m.text); break; }
      const r = remotes.get(m.id);
      if (!r) break;
      r.chick.say(m.text);
      logChat(r.p.name, m.text);
      break;
    }
    case 'sys': logChat(null, m.text); break;
    case 'park': parkScooter(m.id, m); break;
    case 'jobs': showJobs(m.offers, m.left); break;
    case 'job': gotJob(m.job, m.done, m.fail); break;
    case 'quests': gotQuests(m); if (m.just) exchange.setLife(m.just.life); break;
    case 'life': exchange.setLife(m.life); break;
    case 'evPay': { exchange.setLife(m.life); const e = ISLAND_EVENTS.find((x) => x.id === m.id); toast(`${e?.icon ?? '🎉'} ${e?.name ?? ''}獎金！零用錢 +${m.pay.toLocaleString('en-US')}`, 3800); drums.chime(); break; }
    case 'paid': exchange.setLife(m.life); { const go = payWait.get(m.k); payWait.delete(m.k); go?.(); } break;
    case 'board': boards.get(m.b ?? 'm0')?.setStrokes(m.strokes); boardLoaded.add(m.b ?? 'm0'); break;
    case 'stroke': boards.get(m.b ?? 'm0')?.add(m.st); break;
    case 'w': {
      const c = me && m.id === me.id ? me.chick : remotes.get(m.id)?.chick;
      c?.setWear(m.wear);
      if (me && c === me.chick) toast(m.wear ? `換上${SWIMWEAR.find((s) => s.id === m.wear)?.label ?? '泳衣'}了！可以下水囉 🏊（想脫掉：表情 → 脫下泳衣）` : '換回便服了');
      break;
    }
    case 'deny': {
      toast(m.msg);
      if (me && m.what === 'act') { me.activity = 'idle'; me.spot = null; me.chick.activity = 'idle'; }
      if (me && m.what === 'item') { me.item = null; me.chick.setItem(null); unpaid = null; }
      if (m.what === 'pay') payWait.clear();
      if (m.what === 'home' && homeNow) village.setHome(homeNow.f, homeNow.title); // (an arrangement that didn't save: back as it was)
      break;
    }
    case 'err': {
      if (m.code === 'name') { net?.close(); net = null; showStart(m.msg); }
      else if (m.code === 'elsewhere') {
        // this account is now playing on another device: stop here (no reconnecting), and offer to
        // play here instead (which takes it off the other one)
        net?.close(); net = null;
        const d = document.createElement('div'); d.className = 'card elsewhere';
        d.innerHTML = '<h2>你已經在另一台裝置登入了</h2><p>同一個帳號一次只能在一個地方玩，所以這裡先離線囉。</p><button class="act main">在這裡玩</button>';
        (d.querySelector('button') as HTMLButtonElement).onclick = () => location.reload();
        document.body.append(d);
      }
      else toast(m.msg);
      break;
    }
  }
}

function showStart(err = '') {
  $('start').hidden = false;
  $('hud').hidden = true;
  const e = $('startErr');
  e.textContent = err; e.hidden = !err;
  ($('enter') as HTMLButtonElement).disabled = false;
}

$('enter').addEventListener('click', () => {
  drums.unlock();
  music.start(drums.ctx); band.start();
  profile.name = nameInput.value;
  const name = cleanName(profile.name);
  if (!name) return showStart(profile.name.trim() ? '這個名字不能用，換一個吧' : '先幫小雞取個名字吧');
  profile.name = name;
  store.set('chick.profile', profile);
  ($('enter') as HTMLButtonElement).disabled = true;
  $('start').hidden = true;
  $('hud').hidden = false;
  void exchange.refreshWallet(); // the 啾幣 you have, shown top right
  controls.enabled = true;
  camera.clearViewOffset();
  // tell the server where we were so we carry on from there: after a dropped connection, or
  // when you come back to the game later (your last spot is kept in this browser for a day)
  const saved = store.get<{ x: number; z: number; ry: number; at: number } | null>('chick.place', null);
  const comeBack = saved && Date.now() - saved.at < 24 * 3600 * 1000 ? saved : null;
  net = new Net(() => ({ t: 'hello', name, species: profile.species, style: profile.style, color: profile.color, acc: profile.acc, guest, ...(me ? { x: me.x, z: me.z, ry: me.ry } : comeBack ? { x: comeBack.x, z: comeBack.z, ry: comeBack.ry } : {}) }));
  net.onMessage = onMessage;
  net.onRefused = () => toast('這座島或這個網路的連線太多了，正在幫你換一座島…', 4000);
  net.onStatus = (s) => {
    if (s === 'online') updateBadge();
    else $('islandBadge').textContent = s === 'connecting' ? '連線中…' : '連線中斷，重新連線中…';
  };
  void net.connect(new URLSearchParams(location.search).get('island') ?? '');
});
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('enter').click(); });
// the island is built and the button does something now: let them in
{ const b = $('enter') as HTMLButtonElement; if (b.textContent === '載入中…') { b.textContent = '進入遊樂園'; b.disabled = false; } }
// far-off places you can't see from where you start are built after the game is ready, a piece a frame
setTimeout(() => void village.build(breathe), 300);
setTimeout(() => swimCourse.build(), 900);
// and lift the loading sky away once the island has drawn (two frames, so it's there behind it)
requestAnimationFrame(() => requestAnimationFrame(() => { startFlight(); const bt = document.getElementById('boot'); if (bt) { bt.classList.add('gone'); setTimeout(() => bt.remove(), 700); } }));

// ---------------------------------------------------------------------------
// Sheets (emote / chat / drinks / player card / help)
// ---------------------------------------------------------------------------
const sheets = ['questPanel', 'wardrobePanel', 'jobPanel', 'decorPanel', 'friendPanel', 'wedPanel', 'albumPanel', 'stockPanel', 'blockPanel', 'bookPanel', 'fishPanel', 'liftPanel', 'emotePanel', 'chatPanel', 'drinkPanel', 'playerCard', 'helpPanel', 'boardPanel', 'fortunePanel', 'photoPanel'];
function openSheet(id: string | null) {
  for (const s of sheets) $(s).hidden = s !== id;
  input.enabled = id !== 'chatPanel' && id !== 'boardPanel' && id !== 'friendPanel';
  if (id !== 'friendPanel') { dmWith = null; gpWith = null; }
}
document.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => (b.onclick = () => openSheet(null)));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') openSheet(null);
  // in a town car: H for the horn, R to change the radio station
  if (inTownCar() && document.activeElement?.tagName !== 'INPUT' && !e.repeat) { if (e.key === 'h' || e.key === 'H') honk(); if (e.key === 'r' || e.key === 'R') nextStation(); }
  if (e.key === 'Enter' && !$('hud').hidden && $('chatPanel').hidden && document.activeElement?.tagName !== 'INPUT') {
    openSheet('chatPanel'); $('chatInput').focus(); e.preventDefault();
  }
});

function button(parent: HTMLElement, label: string, onClick: () => void, cls = '') {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.onclick = onClick;
  parent.appendChild(b);
  return b;
}

EMOTES.forEach((e) => button($('emoteGrid'), e.label, () => { doEmote(e.id); openSheet(null); }));
// lying down is a state (like sitting), not an emote: it has its own button
function lieDown() {
  openSheet(null);
  if (!me || me.activity !== 'idle') return;
  me.activity = 'lie'; me.chick.activity = 'lie';
  net?.send({ t: 'act', a: 'lie' });
}
$('btnLie').onclick = () => (me?.activity === 'fish' ? openFishBook() : lieDown());

// ---------------------------------------------------------------------------
// Fishing: sit on the pier's edge, wait for the float to dip, reel in
// ---------------------------------------------------------------------------
const STARS = ['🗑️', '★', '★★', '★★★', '★★★★'];
// ---------------------------------------------------------------------------
// 泰拳: pick an opponent, then fight with four buttons
// ---------------------------------------------------------------------------
function openFighterPicker() {
  const rec = loadRecord();
  $('shopTitle').textContent = '選一位對手 🥊';
  const grid = $('drinkGrid'); grid.innerHTML = '';
  for (const f of FIGHTERS) {
    const r = rec[f.id], b = button(grid, '', () => {
      if (!me || me.spot !== 'ringmt') return;
      openSheet(null); muay.start(f, scene); fightHud(true); ringOff.x = ringOff.z = 0;
      me.chick.fight = { move: 'guard', t: 0 }; camTurn = { ry: me.ry + Math.PI / 2 + 0.4, t: 1.2, dist: 7, h: 1.6 };
      toast(`第一回合，開打！對手：${f.name}`, 2500);
    });
    const i = document.createElement('i'); i.style.background = f.color;
    b.append(i, document.createTextNode(`${f.name} ${'★'.repeat(f.stars)}${r ? `（${r.w} 勝 ${r.l} 敗）` : ''}`));
    const sm = document.createElement('small'); sm.textContent = f.title; sm.style.display = 'block'; sm.style.opacity = '0.75'; b.append(sm);
  }
  openSheet('drinkPanel');
}
let fightEl: HTMLDivElement | null = null;
function fightHud(on: boolean) {
  document.body.classList.toggle('fighting', on);
  if (!on) { fightEl?.remove(); fightEl = null; return; }
  if (fightEl) return;
  fightEl = document.createElement('div'); fightEl.className = 'fight-hud';
  fightEl.innerHTML = `<div class="fh-bars"><div><span>你</span><i><em class="fh-you"></em></i></div><div class="fh-vs">VS</div><div><span class="fh-name"></span><i><em class="fh-them"></em></i></div></div>
    <div class="fh-btns"><button data-m="jab">刺拳</button><button data-m="knee">膝擊</button><button data-m="kick">踢腿</button><button data-m="block" class="fh-block">防守</button><button data-m="quit" class="fh-quit">認輸</button></div>`;
  document.body.append(fightEl);
  fightEl.querySelectorAll('button').forEach((b) => {
    const m = b.dataset.m!;
    if (m === 'block') {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); if (!me) return;
        if (pvp) { if (!pvp.over) { me.chick.fight = { move: 'block', t: 0 }; net?.send({ t: 'mt', m: 'block' }); pvpGuard = true; } }
        else muay.act('block', me.chick, fx);
      });
      for (const ev2 of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev2, () => {
        if (!me) return;
        if (pvp) { if (pvpGuard) { pvpGuard = false; net?.send({ t: 'mt', m: 'unblock' }); if (me.chick.fight?.move === 'block') me.chick.fight = { move: 'guard', t: 0 }; } }
        else muay.release(me.chick);
      });
    } else if (m === 'quit') b.addEventListener('click', () => { standUp(); });
    else b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (!me) return;
      if (pvp) {
        // the server settles every strike; wait out the same cooldown here so presses aren't wasted
        const now = performance.now(), cd = { jab: 350, knee: 600, kick: 850 }[m as 'jab' | 'knee' | 'kick'];
        if (now < pvpReady) return;
        pvpReady = now + cd; pvpGuard = false;
        net?.send({ t: 'mt', m: m as 'jab' | 'knee' | 'kick' });
        return;
      }
      const r = muay.act(m as 'jab' | 'knee' | 'kick', me.chick, fx); if (r) toast(r, 900);
    });
  });
}
muay.onShake = (k) => { if (!comfort) juice.shake(k); };
// the hit feel: freeze on impact, the one hit flashes white, a star burst, the swing's arc;
// the knockout gets a longer freeze and a stretch of slow motion
muay.onHit = (target, at, power, by, ko, blocked) => {
  target.flash(blocked ? 60 : 90 + power * 60);
  juice.hitStop(ko ? 260 : blocked ? 30 : 45 + power * 55);
  juice.spark(at, blocked ? 0.7 : 0.9 + power * 0.9, blocked ? '#bcd8ff' : '#ffffff');
  if (!blocked) juice.swing(by.root, Math.random() < 0.5 ? 1 : -1, 1.35, 1.05);
  if (ko) { juice.slowmo(0.3, 1400); juice.shake(1); juice.ring(new THREE.Vector3(at.x, at.y, at.z), '#fff6c8', 3, false); }
};
muay.onSound = (k) => {
  if (k === 'bell') drums.bell(); else if (k === 'cheer') drums.chime();
  else drums.hit(k === 'kick' ? 'kick' : k === 'block' ? 'hat' : 'snare', k === 'block' ? 0.6 : 1);
};
muay.onAnnounce = (text, kind = 'big') => {
  const el = document.createElement('div'); el.className = `fight-word ${kind}${text.length > 7 ? ' long' : ''}`; el.textContent = text; document.body.append(el);
  setTimeout(() => el.remove(), kind === 'combo' ? 900 : 1400);
};
muay.onEnd = (won, f) => {
  if (won) { drums.chime(); toast(`🏆 KO！你打贏了${f.name}！`, 3500); me?.chick.playEmote('jump'); net?.send({ t: 'emote', e: 'jump' }); }
  else toast(`被${f.name}擊倒了……休息一下再挑戰吧！`, 3500);
  fightHud(false);
  setTimeout(() => { if (me && me.spot === 'ringmt' && !pvp) { muay.stop(me.chick); openFighterPicker(); } }, 600);
};
function updateFightHud() {
  if (pvp && fightEl) {
    (fightEl.querySelector('.fh-you') as HTMLElement).style.width = `${pvp.you}%`;
    (fightEl.querySelector('.fh-them') as HTMLElement).style.width = `${pvp.them}%`;
    (fightEl.querySelector('.fh-name') as HTMLElement).textContent = remotes.get(pvp.opp)?.p.name ?? '對手';
    return;
  }
  const F = muay.fight; if (!F || !fightEl) return;
  (fightEl.querySelector('.fh-you') as HTMLElement).style.width = `${F.you}%`;
  (fightEl.querySelector('.fh-them') as HTMLElement).style.width = `${(F.them / F.f.hp) * 100}%`;
  (fightEl.querySelector('.fh-name') as HTMLElement).textContent = F.f.name;
}
// 泰拳 against another player: red corner (ringmt) vs blue corner (ringmt2). The server keeps the
// health and settles each strike; here we only show it.
let pvp: { opp: string; you: number; them: number; over: boolean } | null = null;
/** where you stand in the ring during a bout, off your corner mark (moved with the joystick) */
const ringOff = { x: 0, z: 0 };
const pvpBase = new Map<string, { x: number; z: number }>(); // where an opponent player stands, as they last told us
const fighting = () => !!muay.fight || !!pvp;
/** the point between the two fighters, for the ringside camera */
function fightMid() {
  const R = MUAY_RING, cm = muay.ceremonyMid();
  if (cm) return new THREE.Vector3(cm.x, R.h + 1.2, cm.z); // the winner and the coach, side by side
  const o = muay.oppPos() ?? (pvp ? remotes.get(pvp.opp)?.chick.root.position : null);
  if (!me || !o) return new THREE.Vector3(R.x, R.h + 1.0, R.z);
  return new THREE.Vector3((me.x + o.x) / 2, R.h + 1.0, (me.z + o.z) / 2);
}
/** in a bout: your spot in the ring, footwork on top, always facing the other fighter */
function fightStance(cornerId: string, ox: number, oz: number, step: number, knock: number, t: number) {
  if (!me) return;
  const sp = SPOT_BY_ID[cornerId], b = inRing(sp.x + ringOff.x, sp.z + ringOff.z);
  ringOff.x = b.x - sp.x; ringOff.z = b.z - sp.z;
  let ux = ox - b.x, uz = oz - b.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  const f = step * 0.5 - knock, bob = Math.sin(t * 1.7) * 0.08;
  me.x = b.x + ux * f - uz * bob; me.z = b.z + uz * f + ux * bob; me.ry = Math.atan2(ux, uz);
  if (muay.champion === me.chick) me.ry = 0; // the winner turns to the crowd with the coach
}
let pvpApproach = 0, pvpReady = 0, pvpGuard = false, pvpJabs = 0, pvpWaitToast = -1e9, oppStep = 0, oppKnock = 0;
const otherCorner = (s: string | null | undefined) => (s === 'ringmt' ? 'ringmt2' : s === 'ringmt2' ? 'ringmt' : null);
function ringOpponent() {
  const oc = otherCorner(me?.spot);
  if (!oc) return null;
  for (const r of remotes.values()) if (r.p.spot === oc) return r;
  return null;
}
const settle = (c: Chick) => { if (c.fight && !['block', 'guard', 'ko', 'win', 'raised'].includes(c.fight.move) && c.fight.t > 0.6) c.fight = { move: 'guard', t: 0 }; };
function pvpTick(t: number, dt: number) {
  if (!me) return;
  const r = ringOpponent();
  if (r && (!pvp || pvp.opp !== r.p.id)) {
    // someone stepped into the other corner: fight them (instead of any practice bout)
    if (muay.fight) { muay.stop(me.chick); toast(`${r.p.name} 上台挑戰你了！`, 2500); }
    openSheet(null); // close the opponent picker
    pvp = { opp: r.p.id, you: 100, them: 100, over: false }; pvpBase.delete(r.p.id);
    fightHud(true); camTurn = null;
    fightEl?.classList.toggle('flip', me.spot === 'ringmt2'); // in the blue corner you stand on the right
    me.chick.fight = { move: 'guard', t: 0 }; r.chick.fight = { move: 'guard', t: 0 };
    muay.meStep = 0; muay.meKnock = 0; oppStep = 0; oppKnock = 0; pvpApproach = 0; ringOff.x = ringOff.z = 0;
    muay.onSound('bell'); muay.onAnnounce('ROUND 1', 'big');
    setTimeout(() => { if (pvp && !pvp.over) { muay.onAnnounce('FIGHT!', 'big'); muay.onSound('cheer'); } }, 1100);
  } else if (!r && pvp) {
    const was = remotes.get(pvp.opp);
    if (was) { was.chick.fight = null; const sp = SPOT_BY_ID[was.p.spot ?? '']; if (sp) was.tx = sp.x; }
    pvpBase.delete(pvp.opp); pvp = null; pvpGuard = false; fightHud(false);
    if (me.spot === 'ringmt' || me.spot === 'ringmt2') {
      me.chick.fight = null; toast('對手下台了', 2000);
      if (me.spot === 'ringmt') setTimeout(() => { if (me?.spot === 'ringmt' && !pvp && !muay.fight) openFighterPicker(); }, 900);
    }
  }
  if (!pvp && me.spot === 'ringmt2' && t - pvpWaitToast > 15) { pvpWaitToast = t; toast('這裡是藍角，等其他玩家站上紅角就開打 🥊 想打電腦對手請到紅角', 3500); }
  if (!pvp || !r) return;
  updateFightHud();
  // footwork: step in to strike, get knocked back when hit, a light bounce; the opponent too
  muay.meStep *= Math.exp(-dt * 7); muay.meKnock *= Math.exp(-dt * 6); oppStep *= Math.exp(-dt * 7); oppKnock *= Math.exp(-dt * 6);
  // both of you move about the ring; each tells the other where they stand (see the 'move' send)
  const theirs = pvpBase.get(r.p.id) ?? SPOT_BY_ID[r.p.spot!];
  fightStance(me.spot!, theirs.x, theirs.z, muay.meStep, muay.meKnock, t);
  let ux = me.x - theirs.x, uz = me.z - theirs.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  r.tx = theirs.x + ux * (oppStep * 0.5 - oppKnock); r.tz = theirs.z + uz * (oppStep * 0.5 - oppKnock); r.try = muay.champion === r.chick ? 0 : Math.atan2(ux, uz);
  settle(me.chick); settle(r.chick);
}
function onRingMsg(m: Extract<ServerMsg, { t: 'mt' }>) {
  const who = (pid: string) => (me && pid === me.id ? me.chick : remotes.get(pid)?.chick);
  const A = who(m.id), B = who(m.to);
  if (!A || !B) return;
  const mine = !!me && (m.id === me.id || m.to === me.id) && !!pvp;
  const hear = mine || (!!me && roomAt(me.x, me.z)?.id === 'muay');
  if (m.m === 'block') { if (!(me && m.id === me.id)) A.fight = { move: 'block', t: 0 }; return; }
  if (m.m === 'unblock') { if (A.fight?.move === 'block') A.fight = { move: 'guard', t: 0 }; return; }
  if (mine && pvp!.over) {
    // a new bout after a knockout
    pvp!.over = false; A.fight = { move: 'guard', t: 0 }; B.fight = { move: 'guard', t: 0 };
    muay.onAnnounce('FIGHT!', 'big'); muay.onSound('bell');
  }
  A.fight = { move: m.m === 'jab' ? (pvpJabs++ % 2 ? 'cross' : 'jab') : (m.m as 'kick' | 'knee'), t: 0 };
  const step = m.m === 'kick' ? 0.55 : 0.75;
  if (me && m.id === me.id) muay.meStep = step; else if (pvp && m.id === pvp.opp) oppStep = step;
  const hitAt = ({ jab: 150, knee: 250, kick: 300 } as Record<string, number>)[m.m] ?? 200;
  if (m.miss) { // out of reach: it hit only air
    const ap = A.root.position; fx.spawn('揮空', '#c9ced6', new THREE.Vector3(ap.x, 2.4, ap.z), new THREE.Vector3(0, 0.6, 0), 1.0, 0.6);
    if (me && m.id === me.id) toast('太遠了，靠近一點再出招！', 900); else if (me && m.to === me.id) toast('閃開了！', 900);
    return;
  }
  setTimeout(() => {
    const p = B.root.position, V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const knock = m.blocked ? 0.2 : m.m === 'kick' ? 0.7 : 0.45;
    if (me && m.to === me.id) muay.meKnock = knock; else if (pvp && m.to === pvp.opp) oppKnock = knock;
    if (m.blocked) {
      B.fight = { move: 'block', t: 0 };
      fx.spawn('擋！', '#9fb4d8', V3(p.x, 2.4, p.z), V3(0, 0.8, 0), 1.2, 0.7);
      if (hear) muay.onSound('block');
      if (mine || hear) muay.onHit(B, V3(p.x, 1.5, p.z), 0.25, A, false, true);
    } else {
      B.fight = { move: 'hit', t: 0 };
      const hp = V3(p.x, 1.4 + Math.random() * 0.5, p.z);
      fx.spawn(m.m === 'kick' ? '💥' : '👊', '#ff8a3c', hp, V3(0, 1, 0), m.m === 'kick' ? 1.8 : 1.3, 0.6);
      fx.spawn(`-${m.dmg ?? 0}`, me && m.to === me.id ? '#ff5a4f' : '#ffffff', hp.clone().add(V3(0, 0.5, 0)), V3(0.3, 1.3, 0), 1.2, 0.9);
      if (hear) muay.onSound(m.m === 'kick' ? 'kick' : 'punch');
      if (mine) muay.onShake(m.m === 'kick' ? 0.5 : 0.25);
      if (mine || hear) muay.onHit(B, hp, m.m === 'kick' ? 1 : m.m === 'knee' ? 0.75 : 0.5, A, !!m.ko);
    }
    if (mine && m.hp && me && pvp) { const [ha, hb] = m.hp; if (m.id === me.id) { pvp.you = ha; pvp.them = hb; } else { pvp.you = hb; pvp.them = ha; } }
    if (m.ko) {
      B.fight = { move: 'ko', t: 0 }; A.fight = { move: 'win', t: 0 };
      // the coach comes into the ring and raises the winner's wing (everyone in the hall sees it)
      muay.crown(A, B, me && m.id === me.id ? '你' : remotes.get(m.id)?.p.name ?? '');
      if (mine && me && pvp) {
        pvp.over = true;
        const won = m.id === me.id, name = remotes.get(pvp.opp)?.p.name ?? '對手';
        muay.onAnnounce(won ? 'K.O.!' : 'DOWN…', 'ko'); muay.onSound('bell'); muay.onShake(0.8);
        if (won) { drums.chime(); muay.onSound('cheer'); }
        toast(won ? `🏆 KO！你打贏了 ${name}！出招就能再來一場` : `被 ${name} 擊倒了……出招就能再來一場`, 4000);
      }
    }
  }, hitAt);
}
/** 收集冊: everything you've collected or won, any time (not only where it's done): the fish book,
 *  the clovers, the Muay Thai record, the best scores */
function openAlbum() {
  const body = $('albumBody'); body.innerHTML = '';
  const card = (icon: string, title: string, sub: string) => {
    const c = document.createElement('section'); c.className = 'al-card';
    c.innerHTML = `<h3><span>${icon}</span>${title}<small>${sub}</small></h3>`; body.append(c); return c;
  };
  const bar = (got: number, of: number) => `<i class="fish-bar"><em style="width:${of ? Math.round((got / of) * 100) : 0}%"></em></i>`;
  // the fish book: every species, a dark outline until you've caught one
  const gotFish = FISH.filter((f) => fishing.dex[f.id]).length;
  const fc = card('🐟', '魚圖鑑', `${gotFish} / ${FISH.length} 種`);
  fc.insertAdjacentHTML('beforeend', bar(gotFish, FISH.length));
  const thumbs = document.createElement('div'); thumbs.className = 'al-fish';
  for (const f of FISH) { const d = fishing.dex[f.id], pic = drawFish(f.id, f.color, !!d); pic.title = d ? `${f.name}・最大 ${d.best} cm` : '？？？'; thumbs.append(pic); }
  fc.append(thumbs);
  const openFish = document.createElement('button'); openFish.className = 'al-go'; openFish.textContent = '打開魚圖鑑 →'; openFish.onclick = () => openFishBook(); fc.append(openFish);
  if (!gotFish) fc.insertAdjacentHTML('beforeend', '<p class="al-how">到碼頭邊坐下就能釣魚：浮標往下沉的時候按「收竿」！</p>');
  // clovers: today's and all of them
  const cs = (() => { try { return JSON.parse(localStorage.getItem('chick.clover') ?? 'null') as { total: number } | null; } catch { return null; } })();
  const cp = clovers?.progress() ?? { got: 0, of: 5 };
  const cc = card('🍀', '幸運草', `總共 ${cs?.total ?? 0} 片`);
  cc.insertAdjacentHTML('beforeend', `<p class="al-line">今天找到 <b>${cp.got} / ${cp.of}</b> ${bar(cp.got, cp.of)}</p><p class="al-how">${CLOVER_HOW.replace('🍀 ', '')}</p>`);
  // Muay Thai: wins and losses against each fighter
  const rec = loadRecord(), wins = Object.values(rec).reduce((a, e) => a + e.w, 0);
  const mc = card('🥊', '泰拳戰績', `贏了 ${wins} 場`);
  mc.insertAdjacentHTML('beforeend', `<div class="al-rows">${FIGHTERS.map((f) => { const e = rec[f.id]; return `<div><span>${e?.w ? '🏆' : '　'} ${f.name}</span><b>${e ? `${e.w} 勝 ${e.l} 敗` : '還沒挑戰'}</b></div>`; }).join('')}</div>`);
  // the one you're married to (registered at the 戶政事務所 on the old street)
  const wc = card('💍', '婚姻', mySpouse ? '已婚' : '單身');
  wc.insertAdjacentHTML('beforeend', mySpouse ? `<p class="al-line">和 <b>${esc(mySpouse)}</b> 是夫妻</p>` : '<p class="al-how">到老街的小雞戶政事務所，和另一半一起在 2 號櫃台登記結婚（雙方都要同意）。</p>');
  // the best scores
  const rh = (() => { try { return JSON.parse(localStorage.getItem('chick.rhythm') || '{}') as Record<string, number>; } catch { return {}; } })();
  const best = (id: string) => Math.max(0, ...Object.entries(rh).filter(([k]) => k.startsWith(id + '/')).map(([, v]) => v));
  const mgBest = (() => { try { return JSON.parse(localStorage.getItem('chick.mgBest') || '{}') as Record<string, number>; } catch { return {}; } })();
  const hoopTop = Math.max(0, ...Object.entries(mgBest).filter(([k]) => k.startsWith('hoop/')).map(([, v]) => v));
  const sc = card('🏅', '最佳紀錄', '');
  sc.insertAdjacentHTML('beforeend', `<div class="al-rows"><div><span>🏀 投籃挑戰</span><b>${hoopTop || '—'}</b></div>${SONGS.map((g) => `<div><span>🥁 ${g.name}</span><b>${best(g.id) || '—'}</b></div>`).join('')}</div>`);
  openSheet('albumPanel');
}
$('btnAlbum').onclick = () => { $('btnMore').setAttribute('aria-expanded', 'false'); $('btnMore').closest('.open')?.classList.remove('open'); openAlbum(); };
function openFishBook() {
  const grid = $('fishGrid'); grid.innerHTML = '';
  let got = 0;
  for (const f of FISH) {
    const d = fishing.dex[f.id], el = document.createElement('div');
    el.className = d ? 'fish' : 'fish unknown';
    if (d) got++;
    const pic = drawFish(f.id, f.color, !!d); pic.className = 'fish-pic'; el.append(pic);
    const name = document.createElement('b'); name.textContent = d ? f.name : '？？？'; el.append(name);
    const stars = document.createElement('span'); stars.className = 'fish-stars'; stars.textContent = f.junk ? '雜物' : '★'.repeat(f.stars) + '☆'.repeat(4 - f.stars); el.append(stars);
    const small = document.createElement('small');
    small.textContent = d ? (f.junk ? `釣到 ${d.n} 次` : `${d.n} 隻 · 最大 ${d.best} cm`) : f.night ? '🌙 只在晚上出現' : '還沒釣到';
    el.append(small);
    if (d) { const note = document.createElement('p'); note.textContent = FISH_NOTES[f.id] ?? ''; el.append(note); }
    grid.append(el);
  }
  $('fishCount').innerHTML = `已經釣到 <b>${got}</b> / ${FISH.length} 種<i class="fish-bar"><em style="width:${Math.round((got / FISH.length) * 100)}%"></em></i>`;
  openSheet('fishPanel');
}
fishing.onBite = () => { drums.hit('hat', 0.6); navigator.vibrate?.(60); };
fishing.onMiss = (why) => toast(why === 'early' ? '還沒咬餌，再等等～' : '啊，魚跑掉了……再試一次！', 1600);
/** tell the server about something that only happened on this device (just counted, for the stats) */
const ev = (e: string) => net?.send({ t: 'ev', e });
// A catch is a little scene: the fish leaps out of the water by the float, arcs through the air
// into your wings and you hug it up for a look, the camera coming round in front, bars top and
// bottom like a film, and a big card of what it is. Then it goes in your bucket and you cast again.
interface CatchFx { chick: Chick; obj: THREE.Object3D; t: number; from: THREE.Vector3; held: boolean; tail: THREE.Object3D | null; mine: boolean }
const catches: CatchFx[] = [];
const cine = document.createElement('div'); cine.className = 'cine'; document.body.append(cine);
const catchCard = document.createElement('div'); catchCard.className = 'catch-card'; catchCard.hidden = true; document.body.append(catchCard);
catchCard.onclick = () => (catchCard.hidden = true);
function showCatchCard(f: (typeof FISH)[number], size: number, isNew: boolean, record: boolean) {
  catchCard.innerHTML = '';
  const head = document.createElement('div'); head.className = 'cc-head'; head.textContent = f.junk ? '……釣到了這個' : f.id === 'treasure' ? '挖到寶了！' : '釣到了！';
  const pic = drawFish(f.id, f.color, true); pic.className = 'cc-pic';
  const name = document.createElement('b'); name.className = 'cc-name'; name.textContent = f.name;
  const info = document.createElement('div'); info.className = 'cc-info';
  info.textContent = f.junk ? '🤣 下次一定是大魚！' : `${size} cm　${'★'.repeat(f.stars)}${'☆'.repeat(4 - f.stars)}`;
  catchCard.append(head, pic, name, info);
  // how far along the fish book is, and a new biggest one
  const got = FISH.filter((x) => fishing.dex[x.id]).length;
  const prog = document.createElement('div'); prog.className = 'cc-prog'; prog.innerHTML = `${record && !f.junk ? '<b>🏆 個人最大紀錄！</b>' : ''}<span>魚圖鑑 ${got} / ${FISH.length}</span><i class="fish-bar"><em style="width:${Math.round((got / FISH.length) * 100)}%"></em></i>`;
  catchCard.append(prog);
  if (isNew && !f.junk) { const nb = document.createElement('span'); nb.className = 'cc-new'; nb.textContent = '圖鑑新增！'; catchCard.append(nb); }
  catchCard.hidden = false; catchCard.classList.remove('pop'); void catchCard.offsetWidth; catchCard.classList.add('pop');
}
function endCatch(c: CatchFx) {
  if (c.held) { fx.spawn('✨', '#ffd447', c.chick.hug.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0, 0.8, 0), 1.0, 1.0); c.chick.holdCatch(null); }
  c.obj.removeFromParent();
  catches.splice(catches.indexOf(c), 1);
  if (c.mine) { fishing.reeling = false; cine.classList.remove('on'); setTimeout(() => (catchCard.hidden = true), 600); }
}
/** the catch leaps out of the water by someone's float and flies into their wings */
function startCatch(chick: Chick, spot: string | null, f: (typeof FISH)[number], mine: boolean) {
  for (const c of [...catches]) if (c.chick === chick) endCatch(c);
  const from = fishing.floatAt(spot);
  if (!from) return null;
  const obj = catchModel(f.id, f.color); markDynamic(obj);
  obj.position.copy(from); scene.add(obj);
  let tail: THREE.Object3D | null = null; obj.traverse((o) => { if (!tail && o.userData.tail) tail = o.userData.tail as THREE.Object3D; });
  const c: CatchFx = { chick, obj, t: 0, from, held: false, tail, mine };
  catches.push(c);
  for (let k = 0; k < 5; k++) fx.spawn(k % 2 ? '💧' : '💦', '#7ec8ff', from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.2, (Math.random() - 0.5) * 0.6)), new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.6 + Math.random(), (Math.random() - 0.5) * 1.2), 1.0, 0.9);
  return c;
}
fishing.onCatch = (f, size, isNew, record) => {
  ev('fishcatch');
  if (!me) return;
  net?.send({ t: 'emote', e: 'catch', k: f.id });
  const c = startCatch(me.chick, me.spot, f, true);
  if (!c) return;
  // the pull: the moment freezes as it breaks the surface, a ring spreads on the water
  juice.hitStop(f.stars >= 3 ? 140 : 80); juice.shake(f.stars >= 3 ? 0.4 : 0.22); juice.ring(c.from.clone().setY(c.from.y + 0.35), '#ffffff', 2.6); juice.spark(c.from.clone().setY(c.from.y + 0.5), 1.4);
  if (f.stars >= 4) juice.slowmo(0.4, 900); // a rare one comes up in slow motion
  fishing.reeling = true;
  drums.hit('hat', 0.7);
  camTurn = { ry: me.ry + 0.18, t: 3.6, dist: 4.8, h: 1.7 };
  cine.classList.add('on');
  setTimeout(() => { if (catches.includes(c)) { drums.chime(); showCatchCard(f, size, isNew, record); } }, 900);
};
const hugW = new THREE.Vector3(), hugS = new THREE.Vector3();
/** each frame: the catch flying in, then wriggling in your wings */
function updateCatch(dt: number, t: number) {
  for (const c of [...catches]) {
    if (c.chick.activity !== 'fish' || !c.chick.root.parent) { endCatch(c); continue; }
    c.t += dt;
    if (!c.held) {
      const u = Math.min(1, c.t / 0.9), e = 1 - (1 - u) * (1 - u);
      c.chick.hug.getWorldPosition(hugW); c.chick.hug.getWorldScale(hugS);
      c.obj.position.lerpVectors(c.from, hugW, e); c.obj.position.y += Math.sin(u * Math.PI) * 2.6;
      c.obj.scale.copy(hugS).multiplyScalar(0.7 + u * 0.3);
      c.obj.rotation.set(Math.sin(c.t * 9) * 0.5, c.chick.root.rotation.y + Math.PI / 2 + c.t * 6, Math.sin(c.t * 7) * 0.4); // twisting and flapping through the air
      if (u >= 1) {
        c.held = true; c.obj.position.set(0, 0, 0); c.obj.scale.setScalar(1); c.obj.rotation.fromArray(c.obj.userData.hold as [number, number, number]); // the way that thing is held
        c.chick.holdCatch(c.obj);
        juice.spark(hugW, 1.2, '#fff2c0');
        for (let k = 0; k < 3; k++) fx.spawn(['♥', '✨', '!'][k], ['#ff4d6d', '#ffd447', '#ffffff'][k], hugW.clone().add(new THREE.Vector3((k - 1) * 0.4, 0.6, 0)), new THREE.Vector3((k - 1) * 0.3, 0.9, 0), 1.2, 0.9);
      }
    } else {
      c.obj.rotation.z = (c.obj.userData.hold as number[])[2] + Math.sin(t * 9) * 0.08; // it wriggles
    }
    if (c.tail) c.tail.rotation.y = Math.sin(t * 16) * 0.5;
    if (c.t > 3.9) endCatch(c);
  }
}

// ---------------------------------------------------------------------------
// Picnic mats: one per player, anyone can sit on them and open the basket
// ---------------------------------------------------------------------------
const mats = new Map<string, { mat: Mat; obj: THREE.Object3D }>();
// 戶政事務所: marriage (and divorce) registered at window 2, the two of you there together, the
// one asked saying yes on their own screen. A ring beside your name once you're married.
let mySpouse: string | null = null;
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const HH_COUNTER = SPOT_BY_ID.household;
/** the others standing at window 2 with you */
const atWindow = () => [...remotes.values()].filter((r) => HH_COUNTER && Math.hypot(r.chick.root.position.x - HH_COUNTER.x, r.chick.root.position.z - HH_COUNTER.z) < 3.2);
function openWed() {
  const body = $('wedBody'); body.innerHTML = '';
  const intro = document.createElement('p'); intro.className = 'wed-intro';
  intro.innerHTML = mySpouse
    ? `你和 <b>${esc(mySpouse)}</b> 是夫妻 💍<br><small>要辦離婚，兩個人一起站在櫃台前，由一方申請、另一方同意。</small>`
    : '結婚是<b>登記制</b>：兩個人一起站到櫃台前，一方提出申請、另一方在自己的畫面按「同意」，就完成登記了。';
  body.append(intro);
  const others = atWindow();
  if (!others.length) body.insertAdjacentHTML('beforeend', '<p class="wed-wait">櫃台前只有你一個人喔，請另一半一起過來 👫</p>');
  for (const r of others) {
    const row = document.createElement('div'); row.className = 'wed-row';
    const name = document.createElement('b'); name.textContent = r.p.name + (r.p.sp ? ' 💍' : '');
    const btn = document.createElement('button'); btn.className = 'wed-go';
    const spouse = mySpouse && r.p.sp === profile.name && mySpouse === r.p.name;
    if (spouse) { btn.textContent = '申請兩願離婚'; btn.classList.add('divorce'); btn.onclick = () => { if (confirm(`確定要和 ${r.p.name} 辦離婚登記嗎？`)) { net?.send({ t: 'wed', to: r.p.id, op: 'divorce' }); toast(`已送出申請，等 ${r.p.name} 同意…`, 3000); openSheet(null); } }; }
    else if (!mySpouse && !r.p.sp) { btn.textContent = '💍 申請結婚登記'; btn.onclick = () => { net?.send({ t: 'wed', to: r.p.id, op: 'marry' }); toast(`已送出申請，等 ${r.p.name} 同意…💓`, 3000); openSheet(null); }; }
    else { btn.textContent = r.p.sp ? '對方已經結婚了' : '你已經結婚了'; btn.disabled = true; }
    row.append(name, btn); body.append(row);
  }
  openSheet('wedPanel');
}
/** asked: a card to say yes or no to (only you can answer it) */
function askWed(from: string, name: string, op: 'marry' | 'divorce') {
  document.querySelector('.wed-ask')?.remove();
  const c = document.createElement('div'); c.className = `card wed-ask${op === 'divorce' ? ' divorce' : ''}`;
  c.innerHTML = op === 'marry'
    ? `<div class="wa-icon">💍</div><b>${esc(name)} 想跟你登記結婚</b><p>在小雞戶政事務所 2 號櫃台，願意嗎？</p>`
    : `<div class="wa-icon">📄</div><b>${esc(name)} 想跟你辦離婚登記</b><p>兩願離婚需要你也同意。</p>`;
  const yes = document.createElement('button'); yes.className = 'wa-yes'; yes.textContent = op === 'marry' ? '我願意 💓' : '同意';
  const no = document.createElement('button'); no.className = 'wa-no'; no.textContent = '再想想';
  const done = (ok: boolean) => { net?.send({ t: 'wedAns', from, yes: ok }); c.remove(); };
  yes.onclick = () => done(true); no.onclick = () => done(false);
  const btns = document.createElement('div'); btns.className = 'wa-btns'; btns.append(no, yes); c.append(btns);
  document.body.append(c); drums.chime();
  setTimeout(() => { if (c.isConnected) done(false); }, 80_000);
}
/** registered: the rings (or not) beside the names, and for the two of them a certificate */
function wedded(m: { a: string; b: string; an: string; bn: string; op: 'marry' | 'divorce'; since: number }) {
  const marry = m.op === 'marry';
  for (const [id, name, other] of [[m.a, m.an, m.bn], [m.b, m.bn, m.an]] as const) {
    if (me && id === me.id) { mySpouse = marry ? other : null; me.chick.setTag(marry ? `${profile.name} 💍` : profile.name); refreshVillage(); continue; }
    const r = remotes.get(id); if (!r) continue;
    r.p.sp = marry ? other : null; r.chick.setTag(marry ? `${name} 💍` : name);
    if (marry) { const p = r.chick.root.position; for (let k = 0; k < 6; k++) fx.spawn(['💗', '✨', '💍'][k % 3], '#ff6f91', new THREE.Vector3(p.x, 2.6, p.z), new THREE.Vector3(Math.cos(k) * 0.8, 1.2, Math.sin(k) * 0.8), 1.6, 0.9); }
  }
  if (!me || (m.a !== me.id && m.b !== me.id)) return;
  openSheet(null);
  const day = new Date(m.since).toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'long', day: 'numeric' });
  const card = document.createElement('div'); card.className = `catch-card wed-cert pop${marry ? '' : ' divorce'}`;
  card.innerHTML = marry
    ? `<div class="wc-title">結婚登記完成</div><div class="wc-names">${esc(m.an)} <span>♥</span> ${esc(m.bn)}</div><p>於 ${day} 在小雞戶政事務所完成結婚登記，<br>從今天起是夫妻了！</p><div class="wc-seal">小雞<br>戶政</div><small>記得到右邊的拍照區拍一張 📸</small>`
    : `<div class="wc-title">離婚登記完成</div><div class="wc-names">${esc(m.an)} ・ ${esc(m.bn)}</div><p>於 ${day} 在小雞戶政事務所完成兩願離婚登記。<br>謝謝彼此一起走過的日子。</p><div class="wc-seal">小雞<br>戶政</div>`;
  card.onclick = () => card.remove(); document.body.append(card); setTimeout(() => card.remove(), 9000);
  if (marry) {
    drums.chime(); juice.slowmo(0.5, 900);
    const p = me.chick.root.position; juice.ring(new THREE.Vector3(p.x, 0.05, p.z), '#ff6f91', 3); juice.spark(new THREE.Vector3(p.x, 2.2, p.z), 1.8, '#ffd6e2');
    for (let k = 0; k < 10; k++) fx.spawn(['💗', '✨', '💍', '🌸'][k % 4], '#ff6f91', new THREE.Vector3(p.x, 2.4, p.z), new THREE.Vector3(Math.cos(k * 0.63) * 1.3, 1.5, Math.sin(k * 0.63) * 1.3), 1.8, 1);
    me.chick.playEmote('jump'); net?.send({ t: 'emote', e: 'jump' });
  }
}

// Things put down: one each, on the ground or a table just in front of whoever put it there,
// left there (half-eaten, if it was) until they pick it back up or go
const puts = new Map<string, { put: Put; obj: THREE.Object3D }>();
/** how a thing lies when it's put down (it's held upright to face you): a waffle or a slice of toast
 *  flat on its back, anything on a stick or a cone on its side rather than balanced on its tip */
const LAY: Record<string, [number, number, number]> = {
  waffle: [-Math.PI / 2, 0, 0], chocowaffle: [-Math.PI / 2, 0, 0], toast: [-Math.PI / 2, 0, 0], cookies: [-Math.PI / 2, 0, 0],
  pineapplebun: [-(Math.PI / 2 - 0.2), 0, 0], sandwich: [-0.55, 0, 0],
  icecream: [0, 0, Math.PI / 2], tanghulu: [0, 0, Math.PI / 2], grilledcorn: [0, 0, Math.PI / 2], cottoncandy: [0, 0, Math.PI / 2],
  pinwheel: [0, 0, Math.PI / 2], bouquet: [0, 0, Math.PI / 2],
};
let heldScale = 0.5;
function setPut(id: string, put: Put | null | undefined) {
  const old = puts.get(id);
  if (old) { old.obj.removeFromParent(); puts.delete(id); }
  if (!put) return;
  const inner = buildItem(put.item), lay = LAY[put.item]; if (lay) inner.rotation.set(...lay);
  const obj = new THREE.Group(); obj.add(inner); obj.rotation.y = put.ry;
  placeOn(obj, put.x, put.y, put.z, heldScale); scene.add(obj);
  if (put.b && ITEMS[put.item]?.kind !== 'keep') { obj.updateMatrixWorld(true); const pl = eatPlan(inner, put.item); setLeft(pl, 1 - put.b / BITES); }
  puts.set(id, { put, obj });
}
const _down = new THREE.Raycaster(), _dn = new THREE.Vector3();
/** the height of whatever is just in front of you (a table, a counter, the floor), looking straight down */
function surfaceAhead() {
  if (!me) return 0;
  const x = me.x + Math.sin(me.ry) * 0.75, z = me.z + Math.cos(me.ry) * 0.75, feet = me.chick.root.position.y;
  _down.set(new THREE.Vector3(x, feet + 1.4, z), new THREE.Vector3(0, -1, 0)); _down.far = 2.0; _down.camera = camera; // (name tags and other sprites need it to be tested at all)
  const chicks = new Set<THREE.Object3D>([me.chick.root, ...[...remotes.values()].map((r) => r.chick.root), ...[...puts.values()].map((p) => p.obj)]);
  const hit = _down.intersectObjects(scene.children, true).find((h) => {
    if (!h.object.visible || (h.object as THREE.Sprite).isSprite || !h.face) return false;
    for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (chicks.has(o) || !o.visible) return false;
    return _dn.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > 0.6;
  });
  return hit ? Math.max(feet - 0.3, Math.min(feet + 1.3, hit.point.y)) : feet;
}
function putDown() {
  if (!me || !me.item) return;
  if (LENT.includes(me.item)) return toast('借來的東西要還回去，不能放在這裡喔', 2200);
  if (unpaid && me.item === unpaid) return toast('要先到櫃台結帳喔 🛒', 2000);
  if (puts.has(me.id)) return toast('你已經放了一樣東西，先把它拿回來', 2200);
  heldScale = me.chick.cupScale();
  net?.send({ t: 'put', on: true, y: Math.round(surfaceAhead() * 100) / 100, b: Math.min(BITES - 1, sips) });
}
$('btnPut').onclick = () => putDown();
/** your own thing, close enough to pick up (and your hands free) */
const nearMyPut = () => { const p = me && puts.get(me.id); return !!p && !me!.item && me!.activity === 'idle' && Math.hypot(p.put.x - me!.x, p.put.z - me!.z) < 1.6; };
function setMat(id: string, mat: Mat | null | undefined) {
  const old = mats.get(id);
  if (old) { scene.remove(old.obj); mats.delete(id); }
  if (mat) { const obj = matModel(mat); scene.add(obj); mats.set(id, { mat, obj }); }
}
const onMat = () => !!me && me.activity === 'sit' && !!parseMatSeat(me.spot);
/** sitting somewhere (a meeting table, a café, the cinema) with something to eat or drink */
const seatedWithFood = () => !!me && me.activity === 'sit' && !!me.item && (ITEMS[me.item]?.kind !== 'keep' || me.item === 'book' || me.item === 'paper');
let matColor = store.get<number>('chick.matColor', -1);
if (!(matColor >= 0 && matColor < MAT.colors.length)) { matColor = Math.floor(Math.random() * MAT.colors.length); store.set('chick.matColor', matColor); }
$('btnMat').onclick = () => {
  openSheet(null);
  if (!me) return;
  drums.unlock();
  if (onMat() || atHoop() || atPodium() || seatedWithFood() || me.activity === 'fish') return standUp();
  if (onSkateboard()) return ollie();
  if (me.activity === 'drive' && swanSpot(me.spot) && !swanSpot(me.spot)!.passenger) {
    swanHome = !swanHome;
    if (swanHome) toast('自動划回碼頭中 🦢 推搖桿就能自己划');
    return;
  }
  if (myCourt()) return net?.send({ t: 'vb', k: 'leave' });
  if (me.activity !== 'idle') return;
  if (mats.has(me.id)) net?.send({ t: 'mat', on: false });
  else net?.send({ t: 'mat', on: true, c: matColor });
};
addEventListener('keydown', (e) => {
  if (e.code === 'KeyL' && !e.repeat && document.activeElement?.tagName !== 'INPUT' && !$('hud').hidden) lieDown();
});
QUICK_PHRASES.forEach((q, i) => button($('quickGrid'), q, () => { net?.send({ t: 'quick', q: i }); openSheet(null); }));
$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $<HTMLInputElement>('chatInput');
  const text = inp.value.trim();
  if (text) net?.send({ t: 'chat', text });
  inp.value = '';
  openSheet(null);
  inp.blur();
});
const USE_LABEL = { drink: '喝一口', food: '吃一口', keep: '揮一揮' } as const;
const useLabel = (id: string | null) => (id === 'book' ? '翻開繪本' : id === 'paper' ? '看報紙 📰' : USE_LABEL[ITEMS[id ?? '']?.kind ?? 'food']);
const paperReader = new Newspaper();
function openShop(shopId: string) {
  const shop = SHOPS[shopId];
  if (!shop) return;
  if (shopId === 'household') return openWed();
  if (shopId === 'furniture') return openFurnCatalog();
  if (shopId === 'swimshop' || shopId === 'diveshop' || shopId === 'wfswim') return openSwimShop(shopId);
  $('shopTitle').textContent = shop.name;
  const grid = $('drinkGrid');
  grid.innerHTML = '';
  const game = shopId === 'nm-balloon' || shopId === 'nm-fish';
  // the convenience store: at the counter, pay for what you picked up first
  if (shopId === 'store' && me && unpaid && me.item === unpaid) {
    const pay = button(grid, '', () => {
      if (!me || !unpaid) return;
      const it = ITEMS[unpaid], price = ITEM_PRICE[unpaid] ?? 0;
      if (!canAfford(price)) return;
      openSheet(null);
      payFor('store', () => { unpaid = null; drums.chime(); toast(`嗶！「${it.label}」${price} 元結帳完成，謝謝光臨～ 按「${USE_LABEL[it.kind]}」`, 3000); });
    });
    const i = document.createElement('i'); i.style.background = '#3fae5a';
    pay.append(i, document.createTextNode(`結帳：${ITEMS[unpaid].label} 🛒`));
    { const pr = document.createElement('b'); pr.className = 'pr'; pr.textContent = `👛${ITEM_PRICE[unpaid] ?? 0}`; pay.append(pr); }
    pay.classList.add('pay');
  }
  if (shopId === 'nm-balloon') {
    // the real thing: ten darts at the board, then a prize from the shelf for what you popped
    const b = button(grid, '', () => {
      if (!canAfford(GAME_FEE['nm-balloon'])) return;
      openSheet(null);
      payFor('nm-balloon', () => playBalloons((n) => {
        if (!me) return;
        const prize = balloonPrize(n);
        if (!prize) { toast(n === 0 ? '一顆都沒射中… 貓熊老闆說下次會更好！' : '下次再來玩～'); return; }
        me.item = prize.item; me.chick.setItem(prize.item); sips = 0; net?.send({ t: 'item', item: prize.item });
        const p = me.chick.root.position;
        for (let i = 0; i < 8; i++) fx.spawn(['★', '✨', '🎈'][i % 3], ['#ffd447', '#ff7aa8', '#7ec8ff'][i % 3], new THREE.Vector3(p.x, 2.4, p.z), new THREE.Vector3(Math.cos(i) * 1.2, 1.4, Math.sin(i) * 1.2), 1.4, 0.8);
        drums.chime(); toast(`射破 ${n} 顆！換到「${prize.label}」🎁`, 3500);
      }));
    });
    const i = document.createElement('i'); i.style.background = '#e8473f';
    b.append(i, document.createTextNode('拿 10 支飛鏢開始玩 🎯'));
    { const pr = document.createElement('b'); pr.className = 'pr'; pr.textContent = `👛${GAME_FEE['nm-balloon']}`; b.append(pr); }
    const list = document.createElement('small'); list.style.display = 'block'; list.style.opacity = '0.8';
    list.textContent = BALLOON_PRIZES.map((p) => `${p.min === 10 ? '全中' : `${p.min} 顆`}：${p.label}`).join('　');
    b.append(list);
    openSheet('drinkPanel');
    return;
  }
  // (free: the fridge and shelf at home, a picnic basket, things lent)
  const free = shopId === 'homefridge' || shopId === 'picnic';
  for (const id of shop.items) {
    const it = ITEMS[id];
    const b = button(grid, '', () => {
      if (!me) return;
      if (id === 'goldfish') {
        // the real thing: scoop with a paper poi until it tears (paid for first)
        if (!canAfford(GAME_FEE['nm-fish'])) return;
        openSheet(null);
        payFor('nm-fish', () => playGoldfish((n) => {
          if (!me) return;
          if (n === 0) { toast('紙網破了，一隻都沒撈到… 下次再來挑戰！'); return; }
          me.item = 'goldfish'; me.chick.setItem('goldfish'); sips = 0; net?.send({ t: 'item', item: 'goldfish' });
          const p = me.chick.root.position;
          for (let i = 0; i < 8; i++) fx.spawn(['★', '✨', '♥'][i % 3], ['#ffd447', '#ff7aa8', '#7ec8ff'][i % 3], new THREE.Vector3(p.x, 2.4, p.z), new THREE.Vector3(Math.cos(i) * 1.2, 1.4, Math.sin(i) * 1.2), 1.4, 0.8);
          toast(n === 1 ? '撈到一隻小金魚！帶回家好好照顧 🐟' : `撈到 ${n} 隻！老闆說只能帶一隻回家喔，挑了最可愛的那隻 🐟`, 3500);
        }));
        return;
      }
      const cost = PAY_AT_COUNTER.includes(shopId) || free ? 0 : ITEM_PRICE[id] ?? 0;
      if (!canAfford(cost)) return;
      me.item = id; me.chick.setItem(id); sips = 0;
      net?.send({ t: 'item', item: id });
      openSheet(null);
      // in the store, taking something off the fridge or shelf isn't buying it yet
      unpaid = shopId === 'storefridge' || shopId === 'storeshelf' ? id : null;
      if (unpaid) { toast(`拿了「${it.label}」🛒 記得到櫃台結帳喔`, 3000); return; }
      if (game) {
        const p = me.chick.root.position;
        for (let i = 0; i < 8; i++) fx.spawn(['★', '✨', '♥'][i % 3], ['#ffd447', '#ff7aa8', '#7ec8ff'][i % 3], new THREE.Vector3(p.x, 2.4, p.z), new THREE.Vector3(Math.cos(i) * 1.2, 1.4, Math.sin(i) * 1.2), 1.4, 0.8);
        toast(id === 'balloon' ? '射中了！得到一顆氣球 🎈' : '撈到了！得到一隻小金魚 🐟');
      } else toast(id === 'book' ? '借到一本繪本！找個位子坐下來，按「翻開繪本」' : id === 'paper' ? '拿了一份《小雞財經報》📰 按「看報紙」打開，看完回到報架放回去' : `拿到「${it.label}」！按「${USE_LABEL[it.kind]}」`);
    });
    const i = document.createElement('i'); i.style.background = it.color;
    b.append(i, document.createTextNode(id === 'goldfish' ? '拿一支紙網開始撈 🐟' : game ? `玩一次（獎品：${it.label}）` : it.label));
    // (the price at the end of the button, on its own, never broken across lines)
    const cost = id === 'goldfish' ? GAME_FEE['nm-fish'] : free || game ? 0 : Math.round((ITEM_PRICE[id] ?? 0) * (shopId === 'breakfast' && eventOn('breakfast', evMinute()) ? 0.8 : 1));
    if (cost) { const pr = document.createElement('b'); pr.className = 'pr'; pr.textContent = `👛${cost}`; b.append(pr); }
  }
  openSheet('drinkPanel');
}

function openSwimShop(id: string) {
  $('shopTitle').textContent = id === 'diveshop' ? '潛水店 🤿' : id === 'wfswim' ? '海灘泳衣店 🩱' : '泳衣店 🩱';
  const grid = $('drinkGrid');
  grid.innerHTML = '';
  for (const w of SWIMWEAR) {
    const b = button(grid, '', () => { net?.send({ t: 'wear', wear: w.id }); openSheet(null); });
    const i = document.createElement('i'); i.style.background = `repeating-linear-gradient(90deg, ${w.color} 0 8px, ${w.stripe} 8px 12px)`;
    b.append(i, document.createTextNode(w.label));
  }
  if (me?.chick.wear) button(grid, '脫下泳衣', () => { net?.send({ t: 'wear', wear: null }); openSheet(null); });
  openSheet('drinkPanel');
}

BOARD_COLORS.forEach((c, i) => {
  const b = button($('boardColors'), '', () => {
    for (const w of boards.values()) w.color = i;
    $('boardColors').querySelectorAll('button').forEach((x, j) => x.setAttribute('aria-pressed', String(j === i)));
  });
  const eraser = i === BOARD_COLORS.length - 1;
  if (eraser) {
    // the last "colour" is the board's own white: show it as a little eraser, so you can fix one line
    b.classList.add('eraser'); b.textContent = '小板擦';
    const blk = document.createElement('i'); b.prepend(blk);
  } else b.style.background = c;
  b.setAttribute('aria-label', eraser ? '小板擦：擦掉畫錯的地方' : `顏色 ${i + 1}`);
  b.setAttribute('aria-pressed', String(i === 0));
});
['細', '中', '粗'].forEach((label, i) => {
  const b = button($('boardSizes'), label, () => {
    for (const w of boards.values()) w.size = i;
    $('boardSizes').querySelectorAll('button').forEach((x, j) => x.setAttribute('aria-pressed', String(j === i)));
  });
  b.setAttribute('aria-pressed', String(i === 1));
});
void BOARD_SIZES;
$('boardClear').onclick = () => net?.send({ t: 'clearboard', b: boardId });

// take swimwear off anywhere (except in the water), from the emote sheet
const unwear = button($('emotePanel'), '👙 脫下泳衣', () => {
  openSheet(null);
  if (!me?.chick.wear) return;
  if (inPool(me.x, me.z) || inReef(me.x, me.z) || inSea || Math.hypot(me.x, me.z) > WALK_RADIUS + 0.5) return toast('先上岸再換衣服喔');
  net?.send({ t: 'wear', wear: null });
});
unwear.classList.add('unwear');
$('btnEmote').onclick = () => { unwear.hidden = !me?.chick.wear; openSheet($('emotePanel').hidden ? 'emotePanel' : null); };
$('btnChat').onclick = () => { openSheet($('chatPanel').hidden ? 'chatPanel' : null); };
$('btnHelp').onclick = () => openSheet($('helpPanel').hidden ? 'helpPanel' : null);
// the ⋯ menu on a phone (音樂・音效・說明), closing again when you pick one or tap elsewhere
{ const bar = document.querySelector('.top-actions') as HTMLElement, more = $('btnMore');
  more.onclick = (e) => { e.stopPropagation(); const open = bar.classList.toggle('open'); more.setAttribute('aria-expanded', String(open)); };
  addEventListener('pointerdown', (e) => { if (!bar.contains(e.target as Node)) { bar.classList.remove('open'); more.setAttribute('aria-expanded', 'false'); } });
  // the minimap sits just under the row of buttons, however many lines they take
  const place = () => { const r = bar.getBoundingClientRect(); if (r.height) document.documentElement.style.setProperty('--map-top', `${Math.round(r.bottom + 10)}px`); };
  new ResizeObserver(place).observe(bar); addEventListener('resize', place); setTimeout(place, 500); }
$('openBlocks').onclick = () => { $('blockList').innerHTML = '<p class="muted">讀取中…</p>'; openSheet('blockPanel'); net?.send({ t: 'blocks' }); if (!net) $('blockList').innerHTML = '<p class="muted">進入遊樂園後才看得到</p>'; };
// 防暈 (comfort): for people a moving 3D view makes queasy on a phone. No screen shake, the camera
// never swings round on its own, dragging turns it slower and it settles softly, and a wider lens.
// On by default on touch screens; remembered either way.
function applyComfort() {
  $('btnComfort').textContent = `防暈：${comfort ? '開' : '關'}`; $('btnComfort').setAttribute('aria-pressed', String(comfort));
  controls.rotateSpeed = comfort ? 0.55 : 1; controls.dampingFactor = comfort ? 0.12 : 0.05; juice.calm = comfort;
  resize();
}
$('btnComfort').onclick = () => { comfort = !comfort; store.set('chick.comfort', comfort); applyComfort(); toast(comfort ? '防暈模式開啟：畫面不晃、鏡頭不會自己轉，轉動也比較慢 🙂' : '防暈模式關閉', 2600); };
applyComfort();
$('btnSound').onclick = () => {
  drums.enabled = !drums.enabled; drums.unlock();
  $('btnSound').textContent = `音效：${drums.enabled ? '開' : '關'}`;
  $('btnSound').setAttribute('aria-pressed', String(drums.enabled));
};
music.enabled = store.get('chick.music', true);
function showMusic() {
  $('btnMusic').textContent = `音樂：${music.enabled ? '開' : '關'}`;
  $('btnMusic').setAttribute('aria-pressed', String(music.enabled));
}
showMusic();
$('btnMusic').onclick = () => {
  drums.unlock(); music.start(drums.ctx); band.start();
  music.setEnabled(!music.enabled); store.set('chick.music', music.enabled); showMusic();
};
// ---------------------------------------------------------------------------
// Photo mode: render a clean frame, put it in a polaroid frame, save or share
// ---------------------------------------------------------------------------
let photoUrl = '';
function shutter() {
  try {
    const a = drums.ctx; if (!a || !drums.enabled) return;
    const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.08);
    g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.12);
  } catch { /* no audio */ }
}
function takePhoto() {
  ev('photo');
  openSheet(null);
  document.body.classList.add('shooting');
  renderer.render(scene, camera); // draw now so the buffer still holds the frame
  const shot = canvas.toDataURL('image/png');
  document.body.classList.remove('shooting');
  shutter();
  const fl = $('flash'); fl.hidden = false; fl.style.animation = 'none'; void fl.offsetWidth; fl.style.animation = ''; setTimeout(() => (fl.hidden = true), 500);
  const img = new Image();
  img.onload = () => {
    // polaroid: white border, a thicker strip at the bottom with the caption
    const maxW = 1600, k = Math.min(1, maxW / img.width);
    const w = Math.round(img.width * k), h = Math.round(img.height * k), pad = Math.round(w * 0.035), foot = Math.round(w * 0.11);
    const c = document.createElement('canvas'); c.width = w + pad * 2; c.height = h + pad + foot;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fffaf0'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, pad, pad, w, h);
    x.strokeStyle = '#4a3426'; x.lineWidth = Math.max(2, w / 300); x.strokeRect(pad, pad, w, h);
    const d = new Date(), pad2 = (n: number) => String(n).padStart(2, '0');
    const when = `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    x.fillStyle = '#4a3426'; x.textBaseline = 'middle';
    x.font = `900 ${Math.round(foot * 0.36)}px "Noto Sans TC", sans-serif`;
    x.fillText('🐣 小雞遊樂園', pad, h + pad + foot / 2);
    x.textAlign = 'right'; x.font = `700 ${Math.round(foot * 0.22)}px "Noto Sans TC", sans-serif`;
    x.fillText(`${profile.name} · ${net ? islandLabel(net.island) : ''} · ${when}`, c.width - pad, h + pad + foot / 2);
    c.toBlob((blob) => {
      if (!blob) return;
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      photoUrl = URL.createObjectURL(blob);
      ($('photoImg') as HTMLImageElement).src = photoUrl;
      const save = $('photoSave') as HTMLAnchorElement;
      save.href = photoUrl; save.download = `chick-park-${d.getTime()}.png`;
      $('photoShare').hidden = !(navigator.canShare?.({ files: [new File([blob], 'chick-park.png', { type: 'image/png' })] }));
      $('photoShare').onclick = async () => {
        try { await navigator.share({ files: [new File([blob], 'chick-park.png', { type: 'image/png' })], title: '小雞遊樂園' }); } catch { /* cancelled */ }
      };
      openSheet('photoPanel');
    }, 'image/png');
  };
  img.src = shot;
}
function selfie() {
  if (!me) return takePhoto();
  openSheet(null);
  camTurn = { ry: me.ry + 0.25, t: 1.4, dist: 6 };
  me.chick.playEmote(['heart', 'wave', 'kiss', 'dance'][Math.floor(Math.random() * 4)]);
  toast('3、2、1……笑一個！', 1300);
  setTimeout(takePhoto, 1400);
}
$('btnPhoto').onclick = () => { drums.unlock(); takePhoto(); };
$('photoAgain').onclick = takePhoto;
$('photoSelfie').onclick = selfie;

$('btnInvite').onclick = async () => {
  const link = `${location.origin}/?island=${net?.island ?? ''}`;
  try { await navigator.clipboard.writeText(link); toast('已複製邀請連結，傳給朋友就能來同一座島'); }
  catch { toast(link, 6000); }
};

function doEmote(id: string) {
  if (!me) return;
  me.chick.playEmote(id);
  net?.send({ t: 'emote', e: id });
}

function openPlayerCard(id: string) {
  const r = remotes.get(id);
  if (!r) return;
  $('pcName').textContent = r.p.name;
  const body = $('pcBody');
  body.innerHTML = '';
  // give them what you're holding
  if (me?.item) {
    const label = ITEMS[me.item]?.label ?? '';
    button(body, `送給牠「${label}」🎁`, () => {
      if (!me?.item) return;
      if (unpaid && me.item === unpaid) { toast('要先結帳才能送人喔 🛒'); return; }
      const rp = r.chick.root.position;
      if (Math.hypot(rp.x - me.x, rp.z - me.z) > 3.2) { toast('走近一點才能送給牠喔'); return; }
      net?.send({ t: 'give', to: id });
      openSheet(null);
    });
  }
  button(body, '👥 加好友', () => {
    net?.send({ t: 'fr', to: id });
    toast(`已經問 ${r.p.name} 要不要當好友，等牠回答…`, 3000);
    openSheet(null);
  });
  button(body, '封鎖', () => {
    if (!confirm(`封鎖「${r.p.name}」？\n你們會互相看不到，也不能送東西或對打。之後可以在「？」→「封鎖名單」解除。`)) return;
    net?.send({ t: 'block', id });
    toast(`已封鎖「${r.p.name}」，你們互相看不到了`, 3500);
    openSheet(null);
  }, 'warn');
  button(body, '檢舉', () => {
    body.innerHTML = '';
    const p = document.createElement('p'); p.className = 'note'; p.textContent = `為什麼要檢舉「${r.p.name}」？`;
    body.appendChild(p);
    REPORT_REASONS.forEach((reason, i) => button(body, reason, () => { net?.send({ t: 'report', id, reason: i }); openSheet(null); }));
  });
  openSheet('playerCard');
}

// ---------------------------------------------------------------------------
// Friends and private messages: asked face to face (both say yes), then chat from anywhere
// ---------------------------------------------------------------------------
let friends: { k: string; n: string; on: string | null; un: number }[] = [];
let villageAsked = -1e9;
/** who lives in 小雞村's houses, as you see it: you, then your other half, then your friends */
function refreshVillage() {
  const list: Owner[] = [];
  if (account.signedIn) list.push({ name: profile.name, kind: 'me' });
  if (mySpouse) list.push({ name: mySpouse, kind: 'spouse' });
  for (const f of [...friends].sort((a, b) => a.n.localeCompare(b.n, 'zh-Hant'))) if (f.n !== mySpouse && list.length < HOME_PLOTS.length) list.push({ name: f.n, kind: 'friend', k: f.k });
  // (your other half's code, from your friends if they're one)
  const sp = list.find((o) => o.kind === 'spouse'); if (sp) sp.k = friends.find((f) => f.n === sp.name)?.k;
  // a guest's first house waits for them to sign in
  village.setOwners(account.signedIn ? list : [null, ...list], account.signedIn);
  minimap.setHomes(account.signedIn ? list : [null, ...list]);
}
// ---- 小雞賽車場: the race, as this player sees it ----
let raceS: RaceState | null = null;
let raceClock = 0; // (server time minus ours, ms)
let carV = 0; // the car's speed, m/s
let steerS = 0; // the steering, smoothed
let raceTipped = false;
let myLap = 0, myCp = RACE.checkpoints - 1, myDone: number | null = null;
const raceNow = () => Date.now() + raceClock;
const inMyCar = () => !!me && me.activity === 'drive' && !!me.spot?.startsWith('car:');
function gotRace(r: RaceState) {
  raceClock = r.now - Date.now(); raceS = r.start ? r : null;
  const mine = me && r.racers.find((x) => x.id === me!.id);
  if (mine && r.start && raceNow() < r.start) {
    // on the grid: in your slot, facing down the straight, waiting for the lights
    if (isTouch && !raceTipped) { raceTipped = true; toast('手機開車：油門會自動踩，搖桿左右轉彎、往下拉剎車 🏎️', 4500); }
    const gp = raceGrid(mine.slot); me!.x = gp.x; me!.z = gp.z; me!.ry = gp.ry; carV = 0; myLap = 0; myCp = RACE.checkpoints - 1; myDone = null;
  }
  $('raceHud').hidden = !mine;
}
/** where everyone is in the race: humans by their checkpoints, AI cars by the clock */
function raceOrder() {
  if (!raceS?.start) return [];
  const t = (raceNow() - raceS.start) / 1000, list: { name: string; prog: number; me: boolean; done: number | null }[] = [];
  for (const r of raceS.racers) {
    const isMe = r.id === me?.id, pos = isMe ? me! : remotes.get(r.id)?.p;
    if (!pos) continue;
    const lap = isMe ? myLap : r.lap, n = trackNearest(pos.x, pos.z);
    list.push({ name: r.name, prog: lap * TRACK.L + n.s - (n.s > TRACK.L * 0.8 && lap === 0 ? TRACK.L : 0), me: isMe, done: isMe ? myDone : r.done });
  }
  for (let i = 0; i < raceS.ai; i++) { const slot = raceS.racers.length + i, a = aiAt(slot, t); list.push({ name: AI_NAMES[i % AI_NAMES.length], prog: a.d + TRACK.L, me: false, done: a.done ? aiFinish(slot) * 1000 : null }); }
  return list.sort((x, y) => (x.done !== null && y.done !== null ? x.done - y.done : x.done !== null ? -1 : y.done !== null ? 1 : y.prog - x.prog));
}
const fmt = (ms: number) => { const s = ms / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`; };
/** driving: throttle and brake on forward/back, steering on left/right; slower off the track */
function driveCar(dt: number) {
  if (!me || !raceS?.start) return;
  const t = raceNow() - raceS.start;
  if (t < 0) { carV = 0; return; } // (waiting for the lights)
  const mv = input.move(), n = trackNearest(me.x, me.z), onRoad = n.d < CIRCUIT.width / 2 + 0.6;
  const top = myDone !== null ? 8 : onRoad ? 34 : 12;
  // On a phone the car keeps its foot down by itself: the stick only steers, and pulled back it
  // brakes. (Holding the stick up and steering with the same thumb was too much.)
  const throttle = myDone !== null ? 0.3 : isTouch ? (mv.y < -0.35 ? mv.y : 1) : mv.y;
  if (throttle > 0.05) carV += throttle * (carV < top ? 13 : -6) * dt;
  else if (throttle < -0.05) carV += throttle * (carV > 0 ? 26 : 8) * dt;
  else carV -= Math.sign(carV) * Math.min(Math.abs(carV), 4 * dt);
  if (carV > top) carV -= Math.min(carV - top, (onRoad ? 6 : 18) * dt);
  carV = Math.max(-6, carV);
  // the steering eases in rather than snapping (a thumb on glass jitters)
  steerS += (mv.x - steerS) * Math.min(1, dt * (isTouch ? 7 : 14));
  const steer = -steerS * (isTouch ? 1.45 : 1.7) * Math.min(1, Math.abs(carV) / 7) * Math.sign(carV || 1) * (1 - Math.min(0.45, carV / 80));
  me.ry += steer * dt;
  // and on a phone, with the stick near the middle, a gentle hand on the wheel follows the road:
  // it aims at a point a little way ahead on the racing line
  if (isTouch && carV > 3 && Math.abs(mv.x) < 0.3 && n.d < CIRCUIT.width / 2 + 6) {
    const ahead = trackAt(n.s + 9 + carV * 0.3), want = Math.atan2(ahead.x - me.x, ahead.z - me.z);
    let d = want - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d));
    me.ry += d * Math.min(1, dt * 2.4 * (1 - Math.abs(mv.x) / 0.3));
  }
  const nx = me.x + Math.sin(me.ry) * carV * dt, nz = me.z + Math.cos(me.ry) * carV * dt;
  const p = collide(nx, nz);
  if (Math.hypot(p.x - nx, p.z - nz) > 0.05) carV *= 0.6; // (scraped something: lost speed)
  me.x = p.x; me.z = p.z;
  me.chick.moving = Math.abs(carV) > 0.5;
  // the same checkpoint count the server keeps, for the lap counter on screen
  const cp = Math.floor((trackNearest(me.x, me.z).s / TRACK.L) * RACE.checkpoints) % RACE.checkpoints;
  if (cp === (myCp + 1) % RACE.checkpoints && n.d < CIRCUIT.width / 2 + 8) {
    myCp = cp;
    if (cp === 0) {
      myLap++;
      if (myLap > RACE.laps && myDone === null) {
        myDone = t; myDoneAt = performance.now(); drums.chime(); juice.slowmo(0.5, 900);
        // the finish: where you came, your time, the flag waving, confetti over the car
        const place = raceOrder().filter((x) => x.done !== null && (x.done < t || x.me)).length;
        raceBanner(`🏁 完賽！`, `第 ${place} 名 ${['🥇', '🥈', '🥉'][place - 1] ?? '🎉'} · ${fmt(t)}`, 5200, 'finish');
        for (let k = 0; k < 24; k++) fx.spawn(['🎉', '✨', '🏁', '🎊'][k % 4], ['#ffd23f', '#ff7aa8', '#7fd0ff', '#ffffff'][k % 4], new THREE.Vector3(me.x, 2.4, me.z), new THREE.Vector3(Math.cos(k * 0.9) * 2, 2.2 + (k % 3) * 0.6, Math.sin(k * 0.9) * 2), 2.2, 1.1);
        setTimeout(() => drums.chime(), 400); setTimeout(() => drums.chime(), 800);
      }
      else if (myLap === RACE.laps) { raceBanner('最後一圈！', `第 ${myLap} 圈 / 共 ${RACE.laps} 圈 · 衝啊 🔥`, 2400, 'final'); drums.chime(); }
      else if (myLap > 1) { raceBanner(`第 ${myLap} 圈`, `共 ${RACE.laps} 圈，還有 ${RACE.laps - myLap + 1} 圈`, 2000); drums.hit('rim', 0.5); }
    }
  }
  // the wheels turn with the speed
  const veh = (me.chick as unknown as { vehicle?: THREE.Object3D }).vehicle;
  veh?.traverse((o) => { if (o.userData.wheel) o.rotation.x += carV * dt / 0.42; });
}
function raceHud() {
  if (!raceS?.start || !inMyCar()) { if (inSwim()) return; if (!$('raceHud').hidden) $('raceHud').hidden = true; if (!$('raceCount').hidden) $('raceCount').hidden = true; return; }
  const t = raceNow() - raceS.start, order = raceOrder(), place = order.findIndex((x) => x.me) + 1;
  $('raceHud').hidden = false;
  $('raceHud').innerHTML = `<b class="rh-lap">第 <em>${Math.min(RACE.laps, Math.max(1, myLap))}</em> / ${RACE.laps} 圈</b><span>第 ${place || '-'} 名 / ${order.length}</span><span>${t > 0 ? fmt(myDone ?? t) : '0:00.00'}</span><span class="rh-speed">${Math.round(Math.abs(carV) * 7.2)} km/h</span>`;
  const c = $('raceCount');
  if (t < 0 && t > -12_000) { c.hidden = false; c.textContent = t > -5_000 ? String(Math.ceil(-t / 1000)) : `等其他車手… ${Math.ceil(-t / 1000)}`; c.classList.toggle('small', t <= -5_000); }
  else if (t >= 0 && t < 1200) { c.hidden = false; c.textContent = 'GO!'; c.classList.remove('small'); if (!raceGoShown) { raceGoShown = true; raceBanner(`共 ${RACE.laps} 圈`, '跑完回到「起點・終點」拱門就完賽 🏁', 2600); } }
  else c.hidden = true;
  if (t < 0) raceGoShown = false;
}
let raceGoShown = false, myDoneAt = 0;
/** a big banner across the middle for a moment: a new lap, the last lap, the finish */
function raceBanner(title: string, sub: string, ms: number, kind = '') {
  const el = $('raceBanner');
  el.className = `race-banner ${kind}`;
  el.innerHTML = `${kind === 'finish' ? '<div class="flag">🏁</div>' : ''}<b>${esc(title)}</b><span>${esc(sub)}</span>`;
  el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout((el as unknown as { _t: number })._t);
  (el as unknown as { _t: number })._t = window.setTimeout(() => (el.hidden = true), ms);
}
// ---- 雞TA: the town's cars, driven anywhere on the island
const isAuto = (spot?: string | null) => !!spot?.startsWith('auto');
const inTownCar = () => !!me && me.activity === 'drive' && isAuto(me.spot);
const radio = new CarRadio(drums);
let radioPick = store.get<number>('chick.radio', 0); // the station you last listened to (-1: off)
let lastHonk = 0, lastBump = 0;
let simMv: { x: number; y: number; run: boolean } | null = null; // (debug: a pretend stick, see driveSim)
function honk() { if (performance.now() - lastHonk < 700) return; lastHonk = performance.now(); horn(drums); net?.send({ t: 'emote', e: 'horn' }); }
function nextStation() {
  radioPick = radioPick + 1 >= STATIONS.length ? -1 : radioPick + 1; store.set('chick.radio', radioPick);
  radio.tune(radioPick); music.duck(radioPick >= 0);
  toast(radioPick < 0 ? '📻 收音機關掉了' : `📻 ${STATIONS[radioPick].name}`, 1800);
}
/** every car that isn't yours, where it is: the town's cars parked or under someone else driving
 *  them, and the traffic going up and down the cross street */
function carBodies() { return [...streetBodies(), ...traffic.bodies()]; }
function streetBodies() {
  const out: { x: number; z: number; ry: number }[] = [];
  for (const c of STREET_CARS) {
    if (me?.spot === c.id && me.activity === 'drive') continue;
    const r = [...remotes.values()].find((q) => q.p.a === 'drive' && q.p.spot === c.id && q.chick.root.visible);
    if (r) out.push({ x: r.chick.root.position.x, z: r.chick.root.position.z, ry: r.chick.root.rotation.y });
    else { const sp = SPOT_BY_ID[c.id]; out.push({ x: sp.x, z: sp.z, ry: sp.ry }); }
  }
  return out;
}
/** the nearest point on a car's centre line (from the middle of its front wheels to the back's) */
function carAxis(c: { x: number; z: number; ry: number }, x: number, z: number) {
  const dx = Math.sin(c.ry), dz = Math.cos(c.ry), h = CAR_HALF.l - CAR_HALF.w;
  const k = Math.max(-h, Math.min(h, (x - c.x) * dx + (z - c.z) * dz));
  return { x: c.x + dx * k, z: c.z + dz * k };
}
/** an animal walking about kept out of every car, yours included: the nearest point clear of them */
function npcOutOfCars(x: number, z: number) {
  const all = carBodies(); if (inTownCar()) all.push({ x: me!.x, z: me!.z, ry: me!.ry });
  let moved = false;
  for (const c of all) {
    if (Math.abs(c.x - x) > 4 || Math.abs(c.z - z) > 4) continue;
    const a = carAxis(c, x, z), dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), min = CAR_HALF.w + 0.5;
    if (d < min) { const k = d > 1e-3 ? min / d : 0; x = a.x + (d > 1e-3 ? dx * k : min); z = a.z + dz * k; moved = true; }
  }
  return moved ? { x, z } : null;
}
/** the car's body against everything: three round samples along it, each as wide as the car */
function carCollide(x: number, z: number, ry: number) {
  const dx = Math.sin(ry), dz = Math.cos(ry), h = CAR_HALF.l - CAR_HALF.w;
  let hitPerson = false, hit = false;
  bodyR = CAR_HALF.w - 0.05;
  for (let it = 0; it < 2; it++) for (const o of [h, 0, -h]) {
    const px = x + dx * o, pz = z + dz * o, q = collide(px, pz);
    if (bumped) hitPerson = true;
    if (me && o !== 0 && q.x === me.x && q.z === me.z) { bodyR = BODY_R; return { x: me.x, z: me.z, hit: true, hitPerson }; } // (a hard stop: the pool's edge)
    if (Math.abs(q.x - px) + Math.abs(q.z - pz) > 1e-4) { hit = true; x += q.x - px; z += q.z - pz; }
  }
  bodyR = BODY_R;
  return { x, z, hit, hitPerson };
}
/** driving a town car: forward and back for the pedals, left and right to steer, run to go faster */
function driveTown(dt: number) {
  if (!me) return;
  const mv = simMv ?? input.move(), top = mv.run ? 19 : 14; // (about 50 km/h, 70 with your foot down)
  const throttle = mv.y;
  if (throttle > 0.05) carV += throttle * (carV < 0 ? 16 : carV < top ? 7 : -5) * dt;
  else if (throttle < -0.05) carV += throttle * (carV > 0 ? 18 : 5) * dt;
  else carV -= Math.sign(carV) * Math.min(Math.abs(carV), 3 * dt);
  if (carV > top) carV -= Math.min(carV - top, 5 * dt);
  carV = Math.max(-5, carV);
  steerS += (mv.x - steerS) * Math.min(1, dt * (isTouch ? 6 : 12));
  me.ry += -steerS * 1.5 * Math.min(1, Math.abs(carV) / 4) * Math.sign(carV || 1) * (1 - Math.min(0.4, Math.abs(carV) / 50)) * dt;
  const nx = me.x + Math.sin(me.ry) * carV * dt, nz = me.z + Math.cos(me.ry) * carV * dt;
  const p = carCollide(nx, nz, me.ry);
  if (p.hitPerson && Math.abs(carV) > 0.8) {
    // someone in the way: you stop dead and sound the horn at them
    carV = 0; honk();
    if (performance.now() - lastBump > 3000) { lastBump = performance.now(); toast('前面有人！先停下來 🚗 繞過去喔', 2200); }
  } else if (p.hit) {
    if (Math.abs(carV) > 7 && performance.now() - lastBump > 800) { lastBump = performance.now(); drums.hit('kick', 0.5); juice.shake?.(0.25); navigator.vibrate?.(40); }
    carV *= 0.5;
  }
  me.x = p.x; me.z = p.z;
  me.chick.moving = Math.abs(carV) > 0.5;
  const veh = (me.chick as unknown as { vehicle?: THREE.Object3D }).vehicle;
  veh?.traverse((o) => { if (o.userData.wheel) o.rotation.x += carV * dt / 0.42; });
}
function carHud() {
  const on = inTownCar(), el = $('carHud');
  if (!on) { if (!el.hidden) el.hidden = true; return; }
  el.hidden = false;
  $('chSpeed').textContent = `${Math.round(Math.abs(carV) * 3.6 * 1.4)} km/h`;
  const lab = radioPick < 0 ? '📻 收音機：關' : `📻 ${STATIONS[radioPick].name}`;
  if ($('btnRadio').textContent !== lab) $('btnRadio').textContent = lab;
}
$('btnRadio').addEventListener('click', () => { drums.unlock(); nextStation(); });
$('btnHorn').addEventListener('click', () => { drums.unlock(); honk(); });
// ---- the town's traffic: fed everything that's in the road, each frame
const traffic = new Traffic(scene, fx);
let trafficOff = false; // (debug: hide it, to measure what it costs)
function trafficTick(dt: number) {
  const bl: Blocker[] = [], lumps = (c: { x: number; z: number; ry: number }) => { for (const o of [-1.2, 0, 1.2]) bl.push({ x: c.x + Math.sin(c.ry) * o, z: c.z + Math.cos(c.ry) * o, r: 1.1 }); };
  if (me) { if (inTownCar() || inMyCar()) lumps(me); else bl.push({ x: me.x, z: me.z, r: 0.55, person: true }); }
  for (const r of remotes.values()) { if (!r.chick.root.visible) continue; const p = r.chick.root.position; if (r.p.a === 'drive' && (isAuto(r.p.spot) || r.p.spot?.startsWith('car:'))) lumps({ x: p.x, z: p.z, ry: r.chick.root.rotation.y }); else bl.push({ x: p.x, z: p.z, r: 0.55, person: true }); }
  for (const o of npcs.circles()) bl.push({ x: o.x, z: o.z, r: 0.55, person: true });
  for (const c of streetBodies()) lumps(c);
  const show = !trafficOff && !!me && Math.hypot(me.x - TOWN.crossX, me.z) < 95 && !roomAt(me.x, me.z, 0.5);
  traffic.update(dt, sharedNow(), bl, show, (x, z) => { const d = me ? Math.hypot(x - me.x, z - me.z) : 99; horn(drums, Math.max(0, 1 - d / 35) * 0.7); });
}
// ---- at home: sitting on the sofa and chairs, sleeping in the bed, the TV, the piano, the fridge,
// a book from the shelf, the fish
// (a sitting chick's body rests this far below its root; sleeping, a little less: see Chick's poses)
const SIT_DROP = 0.33, SLEEP_DROP = 0.25;
function homeSeatY(spot: string | null | undefined) {
  if (!parseHomeSeat(spot)) return null;
  const u = village.homeUses().find((q) => q.id === spot);
  return u ? u.y - (u.kind === 'sleep' ? SLEEP_DROP : SIT_DROP) : null;
}
function pickHomeUse() {
  if (!me) return null;
  let best: ReturnType<typeof village.homeUses>[number] | null = null, bd = 1.35;
  for (const u of village.homeUses()) {
    const d = Math.hypot(u.x - me.x, u.z - me.z) - (u.kind === 'sit' || u.kind === 'sleep' ? 0.2 : 0);
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}
function homeUseLabel(u: { kind: string }) {
  return ({ wardrobe: '換造型 👗', sit: '坐下 🪑', sleep: '上床睡覺 💤', tv: tvOn ? '關掉電視' : '打開電視 📺', piano: '彈鋼琴 🎹', fridge: '開冰箱 🧃', book: '拿一本書 📖', fish: '餵魚 🐟' } as Record<string, string>)[u.kind] ?? '使用';
}
function useHome(u: { id: string; kind: string; x: number; z: number; ry: number }) {
  if (!me) return;
  drums.unlock();
  if (u.kind === 'sit' || u.kind === 'sleep') {
    if ([...remotes.values()].some((r) => r.p.spot === u.id && r.p.hm && r.p.hm === homeNow?.hm)) return toast('有人坐了，換個位子吧');
    me.activity = u.kind as Activity; me.spot = u.id; me.x = u.x; me.z = u.z; me.ry = u.ry; me.chick.activity = me.activity; me.chick.blend = 0.9;
    net?.send({ t: 'act', a: u.kind, spot: u.id, x: u.x, z: u.z, ry: u.ry });
    camTurn = { ry: u.ry + 0.4, t: 1.2 };
    if (u.kind === 'sleep') toast('晚安，好好睡一覺 💤', 2000);
    return;
  }
  me.ry = u.ry; // (turn to face it)
  net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry });
  if (u.kind === 'tv') { setTv(!tvOn); return; }
  if (u.kind === 'piano') return playPiano();
  if (u.kind === 'fridge') return openShop('homefridge');
  if (u.kind === 'wardrobe') return openWardrobe();
  if (u.kind === 'book') { me.item = 'book'; me.chick.setItem('book'); sips = 0; net?.send({ t: 'item', item: 'book' }); toast('拿了一本書，坐下來就能看 📖', 2400); return; }
  if (u.kind === 'fish') {
    // a pinch of food on the water: the fish come up for it
    for (let k = 0; k < 8; k++) fx.spawn(k % 2 ? '∘' : '•', k % 2 ? '#e6f7ff' : '#c89a62', new THREE.Vector3(u.x - Math.sin(u.ry) * 0.8 + (k % 3 - 1) * 0.15, 1.15, u.z - Math.cos(u.ry) * 0.8), new THREE.Vector3((k % 3 - 1) * 0.1, 0.25 + (k % 2) * 0.2, 0), 1.2, 0.5);
    toast('灑了一點飼料，魚兒都游過來吃了 🐟', 2200);
  }
}
const _pv = new THREE.Vector3();
// the wardrobe: change your animal, style, colour and accessory; everyone sees it at once
/** the same chick in a new look: where it stands, what it's doing, holding and wearing carried over */
function restyled(old: Chick, opts: ConstructorParameters<typeof Chick>[0], tag: string | null) {
  const c = new Chick(opts);
  c.root.position.copy(old.root.position); c.root.rotation.copy(old.root.rotation);
  c.activity = old.activity; c.blend = 1; c.setItem(old.item); c.setWear(old.wear);
  if (tag) c.setTag(tag);
  scene.add(c.root); old.dispose();
  return c;
}
let lookSent = 0, lookTimer = 0;
function applyLook() {
  if (!me) return;
  me.chick = restyled(me.chick, { ...profile, isMe: true }, mySpouse ? `${profile.name} 💍` : null);
  store.set('chick.profile', profile);
  // (the server takes one change every 1.5 s: send the last pick once that's passed)
  clearTimeout(lookTimer);
  const send = () => { lookSent = performance.now(); net?.send({ t: 'look', species: profile.species, style: profile.style, color: profile.color, acc: profile.acc }); };
  const wait = 1600 - (performance.now() - lookSent);
  if (wait <= 0) send(); else lookTimer = window.setTimeout(send, wait);
}
function openWardrobe() {
  const colors = () => { const list = SPECIES_COLORS[profile.species]; pills($('wColor'), list.map(([c]) => c), (_v, i) => list[i][1], () => profile.color, (v) => (profile.color = v), true, applyLook); };
  pills($('wSpecies'), SPECIES, (v) => SPECIES_LABEL[v], () => profile.species, (v) => { profile.species = v; profile.color = colorFor(v, profile.color); colors(); }, false, applyLook);
  pills($('wStyle'), STYLES, (v) => STYLE_LABEL[v], () => profile.style, (v) => (profile.style = v), false, applyLook);
  colors();
  pills($('wAcc'), ACCESSORIES, (v) => ACC_LABEL[v], () => profile.acc, (v) => (profile.acc = v), false, applyLook);
  openSheet('wardrobePanel');
  // turn round to face the room, so you can see yourself in the new look
  if (me) { me.ry += Math.PI; net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry }); camTurn = { ry: me.ry + (innerWidth > 720 ? -0.5 : 0.15), t: 1.2, dist: 4.2, h: 0.75 }; }
}
// the television: one programme for everyone (it follows the shared clock), drawn a few times a second
let tvOn = false, tvTex: THREE.CanvasTexture | null = null, tvAt = 0;
const tvCanvas = document.createElement('canvas'); tvCanvas.width = 256; tvCanvas.height = 144;
function setTv(on: boolean) {
  tvOn = on;
  if (on && !tvTex) { tvTex = new THREE.CanvasTexture(tvCanvas); tvTex.colorSpace = THREE.SRGBColorSpace; }
  for (const sc of village.tvScreens()) { const m = sc.material as THREE.MeshBasicMaterial; m.map = on ? tvTex : null; m.color.set(on ? '#ffffff' : '#1b2a3a'); m.needsUpdate = true; }
  if (on) drawTv(sharedNow());
}
function drawTv(t: number) {
  const c = tvCanvas.getContext('2d')!, W = 256, H = 144;
  // 小雞電視台: a sunny hillside, a chick hopping across it, the station's name and a news ticker
  const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#8fd0f5'); sky.addColorStop(1, '#e3f5ff'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
  c.fillStyle = '#ffd447'; c.beginPath(); c.arc(214, 30, 14, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.95)'; for (const [x, y] of [[(t * 6) % (W + 80) - 40, 30], [((t * 4) + 140) % (W + 80) - 40, 46]]) { c.beginPath(); c.arc(x, y, 9, 0, Math.PI * 2); c.arc(x + 11, y - 4, 11, 0, Math.PI * 2); c.arc(x + 23, y, 8, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#7fc46a'; c.beginPath(); c.moveTo(0, 104); for (let x = 0; x <= W; x += 8) c.lineTo(x, 100 + Math.sin(x / 40) * 6); c.lineTo(W, H); c.lineTo(0, H); c.fill();
  const cx = ((t * 36) % (W + 60)) - 30, cy = 92 - Math.abs(Math.sin(t * 4)) * 18;
  c.fillStyle = '#ff5a4f'; c.beginPath(); c.ellipse(cx, cy - 17, 5, 7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffe066'; c.strokeStyle = '#4a3426'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 15, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#2b1d14'; for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * 5 + 3, cy - 3, 2.2, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#ff8a3d'; c.beginPath(); c.moveTo(cx + 13, cy); c.lineTo(cx + 19, cy + 2); c.lineTo(cx + 13, cy + 4); c.fill();
  c.fillStyle = '#e8473f'; c.beginPath(); c.roundRect(6, 6, 74, 18, 9); c.fill(); c.fillStyle = '#ffffff'; c.font = `900 12px ${FONT}`; c.textBaseline = 'middle'; c.fillText('📺 小雞電視台', 12, 15.5);
  c.fillStyle = 'rgba(43,45,51,0.85)'; c.fillRect(0, H - 20, W, 20); c.fillStyle = '#ffd447'; c.font = `800 12px ${FONT}`;
  const news = '今日天氣：晴時多雲 ☀️　　啾啾夜市今晚開到半夜　　小雞賽車場最快紀錄等你來挑戰 🏁　　跑腿站有新任務 📦　　';
  const w = c.measureText(news).width, off = (t * 34) % w; c.fillText(news + news, -off, H - 9.5);
  if (tvTex) tvTex.needsUpdate = true;
}
function tvTick() {
  if (!tvOn) return;
  if (!me || roomAt(me.x, me.z)?.id !== 'home') { setTv(false); return; }
  const now = performance.now(); if (now - tvAt < 140) return; tvAt = now; drawTv(sharedNow());
}
// the piano: four bars of the park's own tune, the chords under it, notes floating up
let pianoUntil = 0;
function playPiano() {
  const a = drums.ctx; if (!a || !me || performance.now() < pianoUntil) return;
  const t0 = a.currentTime + 0.08; pianoUntil = performance.now() + 4 * 8 * STEP * 1000;
  for (let bar = 0; bar < 4; bar++) for (let i = 0; i < 8; i++) {
    const m = MELODY[bar][i], at = t0 + (bar * 8 + i) * STEP;
    if (m !== null) band.pianoNote(m, at);
    if (i === 0) for (const c2 of CHORDS[bar % 4].slice(1)) band.pianoNote(c2 - 12, at, 0.1);
    if (m !== null && i % 2 === 0) setTimeout(() => { if (me) fx.spawn(['♪', '♫'][i % 4 ? 0 : 1], '#ff8fb1', new THREE.Vector3(me.x - Math.sin(me.ry) * -0.2, 2.0, me.z), new THREE.Vector3(Math.sin(me.ry) * -0.3, 0.8, Math.cos(me.ry) * -0.3), 1.4, 0.8); }, (at - a.currentTime) * 1000);
  }
  toast('🎹 彈了一首小雞遊樂園的歌', 2000);
}
// ---- 小雞跑腿: the board's list, the errand on its way, and how it ended
const errands = new Errands(scene);
let jobSent = 0;
function showJobs(offers: string[], left: number) {
  const box = $('jobList'); box.innerHTML = '';
  for (const id of offers) {
    const d = jobDef(id); if (!d) continue;
    const card = document.createElement('div'); card.className = 'job-card';
    card.innerHTML = `<div class="ic">${d.from.icon}</div><div class="what">到「${esc(d.from.name)}」拿${esc(d.from.goods)}，送給${esc(d.to.name)}<small>約 ${Math.round(d.dist)} 公尺・限時 ${fmtS(d.limit)}・⚡${fmtS(d.fast)} 內送到多 5 成</small><span class="pay">👛 ${d.pay.toLocaleString('en-US')}</span></div>`;
    const b = document.createElement('button'); b.textContent = errands.job?.id === id ? '進行中' : '接單';
    b.disabled = !!errands.job || left <= 0;
    b.onclick = () => { net?.send({ t: 'job', k: 'take', id }); openSheet(null); };
    card.append(b); box.append(card);
  }
  $('jobLeft').textContent = left > 0 ? `今天還能跑 ${left} 趟` : '今天的跑腿已經跑滿了，明天再來喔';
  if (errands.job) $('jobLeft').textContent += '・手上的跑腿送完才能再接';
  openSheet('jobPanel');
}
const fmtS = (s: number) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function gotJob(job: import('../shared/protocol').JobState | null, done?: { pay: number; fast: boolean; life: number; left: number }, fail?: string) {
  const was = errands.job;
  errands.set(job);
  minimap.target = errands.target();
  if (job && !was) { const d = errands.def!; toast(`接單了！先到「${d.from.name}」拿${d.from.goods} ${d.from.icon}（地圖上的紅點）`, 3600); drums.chime(); }
  if (job?.st === 'drop' && was?.st === 'pick') { const d = errands.def!; toast(`拿到${d.from.goods}了！送給${d.to.name} 🏁 限時 ${fmtS(d.limit)}`, 3200); drums.hit('rim', 0.6); me?.chick.setItem('parcel'); if (me) me.item = 'parcel'; }
  if (!job && me?.item === 'parcel') { me.item = null; me.chick.setItem(null); }
  if (done) {
    raceBanner('📦 送達！', `零用錢 +${done.pay.toLocaleString('en-US')}${done.fast ? '・⚡ 快遞加成' : ''}`, 4200, 'finish');
    setTimeout(() => toast(done.left > 0 ? `今天還能再跑 ${done.left} 趟，回停車場的跑腿任務板接下一單 📋` : '今天的跑腿都跑完了，辛苦啦！明天再來 🐥', 3600), 2600);
    drums.chime(); setTimeout(() => drums.chime(), 350);
    if (me) for (let k = 0; k < 16; k++) fx.spawn(['🪙', '✨', '📦', '🎉'][k % 4], ['#ffd23f', '#ffffff', '#c89a62', '#ff7aa8'][k % 4], new THREE.Vector3(me.x, 2.2, me.z), new THREE.Vector3(Math.cos(k * 1.1) * 1.6, 2 + (k % 3) * 0.5, Math.sin(k * 1.1) * 1.6), 2, 1);
    void exchange.refreshWallet();
  }
  if (fail) toast(fail, 3600);
}
$('btnJobQuit').addEventListener('click', () => { if (errands.job && confirm('要放棄這趟跑腿嗎？')) net?.send({ t: 'job', k: 'quit' }); });
/** each frame: into the marker and it's collected (or handed over) by itself, on foot or at the wheel */
function errandTick(t: number) {
  const el = $('jobHud');
  if (!errands.job || !me) { if (!el.hidden) el.hidden = true; return; }
  errands.update(t);
  const p = errands.target()!, d = errands.def!, dist = Math.hypot(p.x - me.x, p.z - me.z);
  if (dist < p.r && performance.now() - jobSent > 1500) { jobSent = performance.now(); net?.send({ t: 'job', k: errands.job.st === 'pick' ? 'pick' : 'drop' }); }
  const ck = errands.clock();
  if (ck && ck.left < -5 && performance.now() - jobSent > 3000) { jobSent = performance.now(); net?.send({ t: 'job', k: 'drop' }); } // (late: let the server close it)
  const txt = errands.job.st === 'pick'
    ? `${d.from.icon} 到「<b>${esc(d.from.name)}</b>」拿${esc(d.from.goods)}・${Math.round(dist)} m`
    : `🏁 送給<b>${esc(d.to.name)}</b>・${Math.round(dist)} m・<span class="${ck && ck.left < 20 ? 'jh-late' : ''}">⏱ ${fmtS(ck?.left ?? d.limit)}</span>${ck && ck.fast > 0 ? `<span class="jh-fast"> ⚡${fmtS(ck.fast)}</span>` : ''}`;
  const span = $('jhText'); if (span.innerHTML !== txt) span.innerHTML = txt;
  el.hidden = false;
}
/** out of the car: walked over to the circuit's shuttle stop, its button right there to go back */
function toShuttle() {
  if (!me || !onCircuit(me.x, me.z, 40)) return;
  goTo({ x: circuit.stop.x, z: circuit.stop.z - 1.2, ry: 0 }, '回到渡輪碼頭了 ⛴ 按「搭渡輪回遊樂園」就能回去，或走到車庫再開一場');
}
function raceResults(results: { name: string; car: string; ms: number | null }[], best: { name: string; car: string; ms: number }[]) {
  const wasIn = me && results.some((r) => r.name === profile.name);
  const ai = raceS ? Array.from({ length: raceS.ai }, (_, i) => ({ name: AI_NAMES[i % AI_NAMES.length], ms: aiFinish(raceS!.racers.length + i) * 1000, ai: true })) : [];
  raceS = null; $('raceHud').hidden = true; $('raceCount').hidden = true;
  if (!wasIn) return;
  // (let the finish have its moment first: the banner and the confetti, then the results)
  const since = myDoneAt ? performance.now() - myDoneAt : 1e9;
  if (since < 3800) { setTimeout(() => showRaceCard(results, best, ai), 3800 - since); return; }
  showRaceCard(results, best, ai);
}
function showRaceCard(results: { name: string; car: string; ms: number | null }[], best: { name: string; car: string; ms: number }[], ai: { name: string; ms: number; ai: boolean }[]) {
  const all = [...results.map((r) => ({ name: r.name, ms: r.ms, ai: false })), ...ai].sort((x, y) => (x.ms ?? 1e12) - (y.ms ?? 1e12));
  const card = document.createElement('div'); card.className = 'card race-result';
  card.innerHTML = `<h3>🏁 比賽結果</h3><ol>${all.map((r) => `<li class="${r.name === profile.name ? 'me' : ''}"><span>${esc(r.name)}${r.ai ? ' 🤖' : ''}</span><b>${r.ms === null ? '未完賽' : fmt(r.ms)}</b></li>`).join('')}</ol><h4>🏆 本島最快紀錄</h4><ol class="best">${best.slice(0, 5).map((b) => `<li><span>${esc(b.name)}</span><b>${fmt(b.ms)}</b></li>`).join('') || '<li>還沒有紀錄</li>'}</ol>`;
  const ok = document.createElement('button'); ok.className = 'wa-yes'; ok.textContent = '好'; ok.onclick = () => { card.remove(); toShuttle(); }; card.append(ok);
  document.body.append(card);
  const first = all[0]?.name === profile.name;
  if (first) { drums.chime(); for (let k = 0; k < 10; k++) fx.spawn(['🏆', '✨', '🎉'][k % 3], '#ffd447', new THREE.Vector3(me!.x, 2.5, me!.z), new THREE.Vector3(Math.cos(k) * 1.2, 1.6, Math.sin(k) * 1.2), 1.8, 1); }
}
/** the AI cars: a car each with a driver, placed by the clock while a race runs */
const aiCars: { root: THREE.Group; chick: Chick }[] = [];
function aiUpdate(dt: number, t: number, camDir: THREE.Vector3) {
  const run = !!raceS?.start && !!me && onCircuit(me.x, me.z, 30);
  const n = run ? raceS!.ai : 0;
  while (aiCars.length < n) {
    const k = aiCars.length, root = new THREE.Group(), car = carModel(RACE_CARS[(k + 2) % RACE_CARS.length].id);
    const spec = [['fox', '#f28c3a'], ['penguin', '#3a3d44'], ['panda', '#ffffff'], ['rabbit', '#fff6ea']][k % 4];
    const ch = new Chick({ species: spec[0] as never, style: 'mochi', color: spec[1], acc: 'none', name: AI_NAMES[k % AI_NAMES.length], npc: true });
    ch.activity = 'drive'; ch.car = true; root.add(car, ch.root); scene.add(root); aiCars.push({ root, chick: ch });
  }
  aiCars.forEach((a, i) => {
    a.root.visible = i < n;
    if (i >= n) return;
    const slot = raceS!.racers.length + i, at = aiAt(slot, (raceNow() - raceS!.start!) / 1000), lane = (slot % 2 ? -1 : 1) * 2.4;
    const p = trackAt(at.d, lane * Math.min(1, Math.max(0, 1 - (at.d + 10) / 60)) + (slot % 2 ? -0.8 : 0.8));
    a.root.position.set(p.x, 0, p.z); a.root.rotation.y = p.ry;
    a.chick.moving = at.v > 0.5; a.chick.update(dt, t, fx, camDir);
    a.root.traverse((o) => { if (o.userData.wheel) o.rotation.x += at.v * dt / 0.42; });
  });
}

// ---- 小雞海泳賽: the swim race, as this player sees it. The server keeps the checkpoints; this keeps
// the same count for the screen, holds you on the start line through the countdown, and moves the
// AI swimmers by the clock ----
const SWIM_TENT = swimAt(SWIM_RACE.tent.r, SWIM_RACE.tent.l);
let swimS: SwimState | null = null, swimClock = 0;
let mySwimCp = 0, mySwimDone: number | null = null;
const raceNowSwim = () => Date.now() + swimClock;
const inSwim = () => !!me && !!swimS?.start && swimS.racers.some((r) => r.id === me!.id);
function gotSwim(r: SwimState) {
  swimClock = r.now - Date.now();
  const was = inSwim();
  swimS = r.start ? r : null;
  const mine = me && r.racers.find((x) => x.id === me!.id);
  if (mine && r.start && raceNowSwim() < r.start) {
    if (!was) toast('報名好了！下水後跟著圓圈的節奏按「划水」，準準地按才游得快 🏊', 4200);
    mySwimCp = 0; mySwimDone = null; stroke.reset(); swimPlaceWas = 0;
  }
  if (mine) { mySwimCp = Math.max(mySwimCp, mine.cp); if (mine.done !== null) mySwimDone = mine.done; }
  if (was && !mine) { $('raceHud').hidden = true; $('raceCount').hidden = true; }
}
/** before the whistle: on your place on the start line, facing the sea */
function swimHold() {
  if (!me || !inSwim() || raceNowSwim() >= swimS!.start!) return;
  const mine = swimS!.racers.find((r) => r.id === me!.id)!, p = swimSlot(mine.slot);
  me.x = p.x; me.z = p.z; me.ry = p.ry; me.chick.moving = false;
}
/** the checkpoints as you reach them (the same rule the server keeps) */
function swimTrack() {
  if (!me || !inSwim() || mySwimDone !== null) return;
  const t = raceNowSwim() - swimS!.start!;
  if (t < 0 || mySwimCp >= SWIM_CPS) return;
  const c = swimCheckpoint(mySwimCp), atArch = mySwimCp % 3 === 2;
  if (Math.hypot(me.x - c.x, me.z - c.z) > (atArch ? SWIM_RACE.reach.arch : SWIM_RACE.reach.buoy)) return;
  if (atArch && swimLocal(me.x, me.z).r < SWIM_RACE.arch.r - 1.5) return;
  mySwimCp++;
  // (tell the server right now where you were: just grazing a buoy's reach between two updates, it
  // would never see you there, and the race could never finish)
  net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry }); lastSent = { x: me.x, z: me.z, ry: me.ry }; sendT = 0;
  drums.hit('rim', 0.4);
  if (mySwimCp >= SWIM_CPS) { mySwimDone = t; drums.chime(); juice.slowmo(0.5, 700); toast(`🏁 抵達終點！${fmt(t)}`, 4000); }
  else if (mySwimCp % 3 === 0) toast('最後一圈！再衝下水 🔥', 2200);
  else toast(mySwimCp % 3 === 1 ? '繞過 1 號浮標！往 2 號游 →' : mySwimCp % 3 === 2 ? '繞過 2 號浮標！游回岸上的拱門 🏁' : '', 1800);
}
// ---- the stroke: tap as the closing ring meets the target. On the beat it drives you on; rushed
// or mashed it tires you and breaks your rhythm; let it go and you slow to a paddle. Each stroke
// costs breath; run out and you have to stop and gasp ----
let strokeTapped = false;
const strokeOn = () => inSwim() && mySwimDone === null && raceNowSwim() >= (swimS?.start ?? Infinity) && !!me?.chick.swimming;
const stroke = {
  PERIOD: 0.62, m: 0, stam: 1, combo: 0, best: 0, perfects: 0, at: 0, gasp: 0, boostT: 0, lastBoost: -1, word: '', wordAt: 0,
  reset() { Object.assign(this, { m: 0, stam: 1, combo: 0, best: 0, perfects: 0, at: performance.now() / 1000, gasp: 0, boostT: 0, lastBoost: -1 }); },
  /** where the closing ring is: 0 just started, 1 on the target */
  phase(now = performance.now() / 1000) { return (now - this.at) / this.PERIOD; },
  speed() { return 2.0 + this.m * 2.4 + (this.boostT > 0 ? 1.2 : 0); },
  say(w: string, cls = '') { const el = $('skWord'); el.textContent = w; el.className = cls; void el.offsetWidth; el.classList.add('pop'); this.wordAt = performance.now(); },
  tap() {
    if (!me) return;
    const now = performance.now() / 1000, p = this.phase(now), off = Math.abs(p - 1) * this.PERIOD;
    if (this.gasp > 0) { this.say('喘口氣…', 'bad'); return; }
    let kind: 'perfect' | 'good' | 'early';
    if (p < 0.72) kind = 'early'; else if (off < 0.085) kind = 'perfect'; else if (off < 0.19) kind = 'good'; else kind = p > 1 ? 'good' : 'early';
    if (kind === 'perfect') { this.combo++; this.perfects++; this.m = Math.min(1, this.m + 0.2 + Math.min(this.combo, 6) * 0.02); this.stam -= 0.03; this.say(this.combo >= 3 ? `完美 ×${this.combo}` : '完美！'); drums.hit('rim', 0.35); }
    else if (kind === 'good') { this.combo = 0; this.m = Math.min(1, this.m + 0.11); this.stam -= 0.055; this.say('不錯', 'good'); drums.hit('hat', 0.3); }
    else { this.combo = 0; this.m = Math.max(0, this.m - 0.12); this.stam -= 0.08; this.say('太急了', 'bad'); }
    this.best = Math.max(this.best, this.combo);
    this.at = now;
    if (this.stam <= 0) { this.stam = 0; this.gasp = 1.6; this.m *= 0.4; this.say('沒力了！喘口氣', 'bad'); toast('體力用光了，等一下再划 💦', 1600); }
    // the splash of the stroke
    const fw = new THREE.Vector3(Math.sin(me.ry), 0, Math.cos(me.ry)), side = new THREE.Vector3(fw.z, 0, -fw.x).multiplyScalar(this.perfects % 2 ? 0.4 : -0.4);
    const at = me.chick.root.position.clone().add(side).setY(SEA_Y + 0.15);
    for (let k = 0; k < (kind === 'perfect' ? 5 : 3); k++) fx.spawn('•', k % 2 ? '#ffffff' : '#bfe8ff', at, new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8), 0.6, 0.5);
    if (kind === 'perfect' && this.combo % 5 === 0) juice.ring(at, '#ffd23f', 1.4);
  },
  tick(dt: number) {
    if (!me) return;
    const now = performance.now() / 1000;
    this.m = Math.max(0, this.m - 0.22 * dt); // (the water slows you between strokes)
    this.stam = Math.min(1, this.stam + 0.085 * dt);
    if (this.gasp > 0) this.gasp -= dt;
    if (this.boostT > 0) this.boostT -= dt;
    // the ring missed altogether: start the next one, the rhythm lost
    if (this.phase(now) > 1.45) { if (this.combo) this.say('節奏斷了', 'bad'); this.combo = 0; this.at = now; }
    // through a surf lane: a burst of speed and a breath back
    const b = swimBoostAt(me.x, me.z);
    if (b >= 0 && b !== this.lastBoost) { this.lastBoost = b; this.boostT = 1.8; this.m = Math.max(this.m, 0.7); this.stam = Math.min(1, this.stam + 0.25); this.say('衝浪加速！'); drums.chime(); juice.ring(me.chick.root.position.clone().setY(SEA_Y + 0.1), '#9fe0ff', 2.4); }
    if (b < 0 && this.lastBoost >= 0 && Math.hypot(me.x, me.z) < 104) this.lastBoost = -1; // (back on the beach: the next lap's lanes count again)
  },
  hud() {
    const on = strokeOn(); $('strokeHud').hidden = !on; if (!on) return;
    const p = Math.min(1.45, this.phase());
    const sc = this.gasp > 0 ? 1 : p < 1 ? 1 + (1 - p) * 0.75 : 1 - (p - 1) * 0.4;
    $('skClose').style.transform = `scale(${sc.toFixed(3)})`;
    $('skClose').style.opacity = this.gasp > 0 ? '0.25' : '1';
    $('skCombo').textContent = this.combo >= 2 ? `連擊 ${this.combo}` : this.boostT > 0 ? '🌊 加速中' : '划水節奏';
    $('skStam').style.transform = `scaleX(${this.stam.toFixed(3)})`; ($('skStam').parentElement as HTMLElement).classList.toggle('low', this.stam < 0.25);
    $('skSpd').style.transform = `scaleX(${Math.min(1, (this.speed() - 2.0) / 3.6).toFixed(3)})`;
    if (performance.now() - this.wordAt > 700) $('skWord').textContent = '';
  },
};
// (debug: swim the course by itself, stroking perfectly, well, or not at all)
let autoSwim: 'perfect' | 'good' | 'none' | null = null;
function autoSwimMv(camDir: THREE.Vector3) {
  if (!autoSwim || !me || !inSwim() || mySwimDone !== null || raceNowSwim() < swimS!.start!) return null;
  const c = swimCheckpoint(mySwimCp), atArch = mySwimCp % 3 === 2;
  // (aim a little past the buoy on the outside, and up the beach through the arch)
  const tgt = atArch ? swimAt(SWIM_RACE.arch.r - 2.5, 0) : swimAt(SWIM_RACE.buoys[mySwimCp % 3].r + 2, SWIM_RACE.buoys[mySwimCp % 3].l * 1.12);
  const dx = tgt.x - me.x, dz = tgt.z - me.z, d = Math.hypot(dx, dz) || 1; void c;
  const fwd = camDir.clone().negate(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  if (strokeOn() && autoSwim !== 'none') { const ph = stroke.phase(); if (ph >= (autoSwim === 'perfect' ? 1.0 : 1.16)) stroke.tap(); }
  return { x: (dx / d) * right.x + (dz / d) * right.z, y: (dx / d) * fwd.x + (dz / d) * fwd.z, run: true };
}
// (who you've just passed, or who's just passed you)
let swimPlaceWas = 0, swimPlaceAt = 0, swimAhead = '';
function swimOrder() {
  if (!swimS?.start) return [];
  const t = (raceNowSwim() - swimS.start) / 1000, list: { name: string; prog: number; me: boolean; done: number | null }[] = [];
  for (const r of swimS.racers) {
    const isMe = r.id === me?.id, pos = isMe ? me! : remotes.get(r.id)?.p;
    if (!pos) continue;
    const cp = isMe ? mySwimCp : r.cp;
    list.push({ name: r.name, prog: swimProgress(cp, pos.x, pos.z), me: isMe, done: isMe ? mySwimDone : r.done });
  }
  for (let i = 0; i < swimS.ai; i++) { const slot = swimS.racers.length + i, a = swimAiAt(slot, t, i); list.push({ name: SWIM_AI_NAMES[i % SWIM_AI_NAMES.length], prog: swimProgress(a.cp, a.x, a.z), me: false, done: a.done ? swimAiFinish(slot, i) : null }); }
  return list.sort((x, y) => (x.done !== null && y.done !== null ? x.done - y.done : x.done !== null ? -1 : y.done !== null ? 1 : y.prog - x.prog));
}
function swimHud() {
  if (!inSwim()) return;
  const t = raceNowSwim() - swimS!.start!, order = swimOrder(), place = order.findIndex((x) => x.me) + 1;
  const lap = Math.min(SWIM_RACE.laps, Math.floor(mySwimCp / 3) + 1), k = mySwimCp % 3;
  const next = mySwimDone !== null ? '完賽 🎉' : k < 2 ? `→ ${k + 1} 號浮標` : '→ 拱門';
  if (t > 3000 && mySwimDone === null && place) {
    const now = performance.now();
    if (swimPlaceWas && place !== swimPlaceWas && now - swimPlaceAt > 1500) {
      swimPlaceAt = now;
      if (place < swimPlaceWas) { const passed = order[place]?.name; if (passed) { toast(`超越了${passed}！現在第 ${place} 名 🔥`, 1600); drums.hit('snare', 0.35); } }
      else { const by = order[place - 2]?.name; if (by) toast(`被${by}超越了！加油 💦`, 1600); }
    }
    swimPlaceWas = place; swimAhead = order[place - 2]?.name ?? '';
  }
  $('raceHud').hidden = false;
  $('raceHud').innerHTML = `<b>🏊 第 ${lap}/${SWIM_RACE.laps} 圈</b><span>第 ${place || '-'} 名 / ${order.length}</span><span>${t > 0 ? fmt(mySwimDone ?? t) : '0:00.00'}</span><span class="rh-speed">${next}</span>`;
  const c = $('raceCount');
  if (t < 0 && t > -12_000) { c.hidden = false; c.textContent = t > -5_000 ? String(Math.ceil(-t / 1000)) : `等其他選手… ${Math.ceil(-t / 1000)}`; c.classList.toggle('small', t <= -5_000); }
  else if (t >= 0 && t < 1200) { c.hidden = false; c.textContent = '嗶！出發！'; c.classList.remove('small'); }
  else c.hidden = true;
  if (t >= 0 && t < 60 && !swimHorn) { swimHorn = true; drums.chime(); } else if (t < 0) swimHorn = false;
}
let swimHorn = false;
function swimResults(results: { name: string; ms: number | null }[], best: { name: string; ms: number }[]) {
  const wasIn = me && results.some((r) => r.name === profile.name);
  const ai = swimS ? Array.from({ length: swimS.ai }, (_, i) => ({ name: SWIM_AI_NAMES[i % SWIM_AI_NAMES.length], ms: swimAiFinish(swimS!.racers.length + i, i), ai: true })) : [];
  swimS = null; $('raceHud').hidden = true; $('raceCount').hidden = true;
  if (!wasIn) return;
  const all = [...results.map((r) => ({ name: r.name, ms: r.ms, ai: false })), ...ai].sort((x, y) => (x.ms ?? 1e12) - (y.ms ?? 1e12));
  const card = document.createElement('div'); card.className = 'card race-result';
  const myPlace = all.findIndex((r) => r.name === profile.name) + 1, mine = all[myPlace - 1];
  const pbWas = store.get<number>('chick.swimPB', 0), pb = mine?.ms && (!pbWas || mine.ms < pbWas);
  if (pb) store.set('chick.swimPB', mine!.ms);
  const medal = mine?.ms === null ? '😵 未完賽' : ['🥇 冠軍！', '🥈 第二名', '🥉 第三名'][myPlace - 1] ?? `第 ${myPlace} 名`;
  card.innerHTML = `<h3>🏊 海泳賽結果</h3><p class="rr-medal">${medal}</p><p class="rr-stats">完美划水 ${stroke.perfects} 次・最高連擊 ${stroke.best}${pb ? '<br><b>✨ 個人最佳紀錄！</b>' : pbWas ? `<br>個人最佳 ${fmt(pbWas)}` : ''}</p><ol>${all.map((r) => `<li class="${r.name === profile.name ? 'me' : ''}"><span>${esc(r.name)}${r.ai ? ' 🤖' : ''}</span><b>${r.ms === null ? '未完賽' : fmt(r.ms)}</b></li>`).join('')}</ol><h4>🏆 本島最快紀錄</h4><ol class="best">${best.slice(0, 5).map((b) => `<li><span>${esc(b.name)}</span><b>${fmt(b.ms)}</b></li>`).join('') || '<li>還沒有紀錄</li>'}</ol>`;
  const ok = document.createElement('button'); ok.className = 'wa-yes'; ok.textContent = '好'; ok.onclick = () => card.remove(); card.append(ok);
  document.body.append(card);
  if (all[0]?.name === profile.name) { drums.chime(); for (let k = 0; k < 10; k++) fx.spawn(['🏆', '✨', '🎉'][k % 3], '#ffd447', new THREE.Vector3(me!.x, 2.5, me!.z), new THREE.Vector3(Math.cos(k) * 1.2, 1.6, Math.sin(k) * 1.2), 1.8, 1); }
}
/** the AI swimmers, in race caps and swimwear, placed by the clock */
const swimAis: Chick[] = [];
function swimAiUpdate(dt: number, camDir: THREE.Vector3) {
  const near = !!me && Math.hypot(me.x - SWIM_TENT.x, me.z - SWIM_TENT.z) < 90;
  const n = swimS?.start && near ? swimS.ai : 0;
  while (swimAis.length < n) {
    const k = swimAis.length, spec = [['penguin', '#3a3d44'], ['dog', '#e0a060'], ['cat', '#f3efe6'], ['bear', '#9a6b47']][k % 4];
    const ch = new Chick({ species: spec[0] as never, style: 'mochi', color: spec[1], acc: 'none', name: SWIM_AI_NAMES[k % SWIM_AI_NAMES.length], npc: true });
    ch.setWear(SWIMWEAR[(k * 2 + 1) % SWIMWEAR.length].id); scene.add(ch.root); swimAis.push(ch);
  }
  swimAis.forEach((ch, i) => {
    ch.root.visible = i < n;
    if (i >= n) return;
    const slot = swimS!.racers.length + i, a = swimAiAt(slot, (raceNowSwim() - swimS!.start!) / 1000, i);
    const st = seaStand(a.x, a.z, ch.swimming);
    ch.swimming = !!st?.swim; ch.moving = a.moving;
    ch.root.position.set(a.x, st ? st.y : groundHeight(a.x, a.z), a.z); ch.root.rotation.y = a.ry;
    ch.update(dt, t, fx, camDir);
  });
}

// ---- 小雞家具行: walk up to a piece to buy it, or look through the catalogue at the counter ----
const FURN_ROOM = SHOP_ROOMS.find((r) => r.id === 'furniture')!;
function showroomPiece(): FurnitureId | null {
  if (!me || roomAt(me.x, me.z)?.id !== 'furniture') return null;
  let best: FurnitureId | null = null, bd = 0.85;
  for (const p of FURN_SHOW) {
    const { hw, hd } = footprint(p), lx = me.x - FURN_ROOM.x - p.x, lz = me.z - FURN_ROOM.z - p.z;
    const d = Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(lz) - hd));
    if (d < bd) { bd = d; best = p.t; }
  }
  return best;
}
function buyFurniture(t: FurnitureId) {
  if (!account.signedIn) { toast('登入之後才能買家具，買的家具會送到你在小雞村的家 🏠', 4000); return; }
  const f = FURNITURE[t];
  const life = exchange.life ?? 0;
  if (life < f.price) { toast(`👛 零用錢不夠喔：「${f.name}」要 ${f.price.toLocaleString('en-US')}，你有 ${life.toLocaleString('en-US')}。做每日任務 📋 或跑腿 📦 賺一點吧`, 4600); return; }
  if (confirm(`用 ${f.price.toLocaleString('en-US')} 零用錢買「${f.name}」？\n會送到你在小雞村的家，放在儲藏室裡。`)) net?.send({ t: 'homeBuy', f: t });
}
/** the catalogue at the counter: everything in the shop, with its price */
function openFurnCatalog() {
  const box = $('decorBody'); box.innerHTML = '';
  $('decorPanel').querySelector('h2')!.textContent = '📖 小雞家具行・型錄';
  box.insertAdjacentHTML('beforeend', `<p class="note">${account.signedIn ? '買的家具會送到你在小雞村的家，放在儲藏室；回家按「🛋️ 佈置」就能擺出來。' : '登入之後才能買家具（會送到你在小雞村的家）。'}</p>`);
  for (const t of Object.keys(FURNITURE) as FurnitureId[]) {
    const f = FURNITURE[t], d = document.createElement('div'); d.className = 'dc-row';
    d.innerHTML = `<span>${esc(f.name)}<small>👛 ${f.price.toLocaleString('en-US')}</small></span>`;
    button(d, '買', () => buyFurniture(t), 'chip'); box.append(d);
  }
  openSheet('decorPanel');
}

// ---- in a home: going in, the door, arranging the furniture ----
let visitWant: { k: string; n: string; plot: number } | null = null;
let homeNow: { mine: boolean; k: string; title: string; hm: string; plot: number; f: Placed[]; own: Partial<Record<FurnitureId, number>>; open: boolean } | null = null;
let placing: { p: Placed; from: number | null } | null = null;
function gotHome(m: { k: string; n: string; mine: boolean; hm: string; f: Placed[]; own?: Partial<Record<FurnitureId, number>>; open?: boolean }) {
  const inside = !!me && roomAt(me.x, me.z)?.id === 'home';
  const title = m.mine ? `${profile.name} 的家` : `${m.n || visitWant?.n || '好友'} 的家`;
  homeNow = { mine: m.mine, k: m.k, title, hm: m.hm, plot: visitWant?.plot ?? homeNow?.plot ?? 0, f: m.f, own: m.own ?? homeNow?.own ?? {}, open: m.open ?? homeNow?.open ?? false };
  village.setHome(m.f, title);
  if (!$('decorPanel').hidden) drawDecor();
  if (!inside) goTo(homeEntry, m.mine ? '歡迎回家 🏠 按「🛋️ 佈置」可以擺家具' : `歡迎來到${title}！`);
  visitWant = null;
}
function askKnock(k: string, n: string) {
  document.querySelector('.knock-ask')?.remove();
  const c = document.createElement('div'); c.className = 'card wed-ask fr-ask knock-ask';
  c.innerHTML = `<div class="wa-icon">🚪</div><b>${esc(n)} 在你家門口敲門</b><p>要開門請牠進來坐坐嗎？</p>`;
  const yes = document.createElement('button'); yes.className = 'wa-yes'; yes.textContent = '開門 😊';
  const no = document.createElement('button'); no.className = 'wa-no'; no.textContent = '等一下';
  const done = (ok: boolean) => { net?.send({ t: 'knockAns', k, yes: ok }); c.remove(); };
  yes.onclick = () => done(true); no.onclick = () => done(false);
  const btns = document.createElement('div'); btns.className = 'wa-btns'; btns.append(no, yes); c.append(btns);
  document.body.append(c); drums.hit('rim', 0.5); setTimeout(() => drums.hit('rim', 0.4), 220);
  setTimeout(() => { if (c.isConnected) done(false); }, 60_000);
}
const ownedLeft = (t: FurnitureId) => (homeNow?.own[t] ?? 0) - (homeNow?.f.filter((p) => p.t === t).length ?? 0);
function drawDecor() {
  if (!homeNow) return;
  const box = $('decorBody'); box.innerHTML = '';
  const row = (html: string) => { const d = document.createElement('div'); d.className = 'dc-row'; d.innerHTML = html; box.append(d); return d; };
  // friends may come in without knocking?
  const op = row(`<span><b>好友可以直接進來</b><small>關掉的話，好友要敲門等你開門</small></span>`);
  button(op, homeNow.open ? '開' : '關', () => net?.send({ t: 'homeOpen', open: !homeNow!.open }), `chip dc-tog${homeNow.open ? ' on' : ''}`);
  box.insertAdjacentHTML('beforeend', `<div class="fr-sec"><b>家裡的家具（${homeNow.f.length}）</b></div>`);
  homeNow.f.forEach((p, i) => {
    const r = row(`<span>${esc(FURNITURE[p.t].name)}</span>`);
    button(r, '移動', () => startPlace({ ...p }, i), 'chip');
    button(r, '收起', () => { homeNow!.f = homeNow!.f.filter((_, k) => k !== i); saveHome(); }, 'chip');
  });
  const stored = (Object.keys(FURNITURE) as FurnitureId[]).filter((t) => ownedLeft(t) > 0);
  if (stored.length) {
    box.insertAdjacentHTML('beforeend', '<div class="fr-sec"><b>儲藏室</b></div>');
    for (const t of stored) { const r = row(`<span>${esc(FURNITURE[t].name)} <small>×${ownedLeft(t)}</small></span>`); button(r, '擺出來', () => startPlace({ t, x: 0, z: 0, r: 0 }, null), 'chip dc-go'); }
  }
  box.insertAdjacentHTML('beforeend', '<p class="note">想要新家具？到老街底的「小雞家具行」逛逛，買了會送到這裡的儲藏室 📦</p>');
}
function saveHome() { if (!homeNow) return; village.setHome(homeNow.f, homeNow.title); net?.send({ t: 'homeSave', f: homeNow.f }); drawDecor(); }
/** carrying a piece about: it sits on the floor in front of you, and goes down where it fits */
function startPlace(p: Placed, from: number | null) {
  placing = { p, from }; openSheet(null);
  $('placeName').textContent = FURNITURE[p.t].name; $('placeBar').hidden = false;
  village.hidePiece(from);
}
function endPlace() { placing = null; $('placeBar').hidden = true; village.ghost(null); village.hidePiece(null); }
function placeTick() {
  if (!placing || !me || !homeNow) return;
  const R = HOME_ROOM, p = placing.p, { hw, hd } = footprint(p), reach = Math.max(hw, hd) + 0.75;
  const snap = (v: number) => Math.round(v * 4) / 4;
  p.x = snap(me.x - R.x + Math.sin(me.ry) * reach); p.z = snap(me.z - R.z + Math.cos(me.ry) * reach);
  p.x = Math.max(-R.w / 2 + hw, Math.min(R.w / 2 - hw, p.x)); p.z = Math.max(-R.d / 2 + hd, Math.min(R.d / 2 - hd, p.z));
  const others = homeNow.f.filter((_, k) => k !== placing!.from);
  const ok = placeOk(p, others) && !(Math.abs(me.x - R.x - p.x) < hw && Math.abs(me.z - R.z - p.z) < hd);
  village.ghost(p, ok); ($('placeOk') as HTMLButtonElement).disabled = !ok;
}
$('placeTurn').onclick = () => { if (placing) placing.p.r = (placing.p.r + 1) % 4; };
$('placeNo').onclick = () => endPlace();
$('placeOk').onclick = () => {
  if (!placing || !homeNow) return;
  const p = { ...placing.p }, f = homeNow.f.filter((_, k) => k !== placing!.from);
  homeNow.f = [...f, p]; endPlace(); saveHome(); openSheet(null);
  drums.hit('kick', 0.3);
};
$('btnDecor').onclick = () => { $('decorPanel').querySelector('h2')!.textContent = '🛋️ 佈置我的家'; drawDecor(); openSheet('decorPanel'); };

function houseDoor() {
  const d = village.doorAt(me!.x, me!.z);
  return d ? { owner: d.owner, first: d.plot.i === 0 && !account.signedIn, plot: d.plot.i } : null;
}
let dmWith: { k: string; n: string } | null = null;
let dmLog: { me: boolean; text: string; at: number }[] = [];
let unreadAll = 0;
let groups: { g: string; n: string; m: number; un: number; at: number }[] = [];
type GroupView = { g: string; n: string; owner: boolean; mine: string; members: { k: string; n: string }[]; list: { k: string; n: string; me: boolean; text: string; at: number }[] };
let gpWith: GroupView | null = null;
let gpMaking = false;
function setUnread(n: number) {
  unreadAll = Math.max(0, n);
  for (const id of ['btnFriends', 'btnMore']) { const d = $(id).querySelector<HTMLElement>('.dot'); if (d) { d.hidden = !unreadAll; d.textContent = unreadAll > 9 ? '9+' : String(unreadAll); } }
}
function askFriend(from: string, name: string) {
  document.querySelector('.fr-ask')?.remove();
  const c = document.createElement('div'); c.className = 'card wed-ask fr-ask';
  c.innerHTML = `<div class="wa-icon">👥</div><b>${esc(name)} 想跟你當好友</b><p>當了好友就能互相私訊，不在同一座島也收得到。</p>`;
  const yes = document.createElement('button'); yes.className = 'wa-yes'; yes.textContent = '好呀 😊';
  const no = document.createElement('button'); no.className = 'wa-no'; no.textContent = '先不要';
  const done = (ok: boolean) => { net?.send({ t: 'frAns', from, yes: ok }); c.remove(); };
  yes.onclick = () => done(true); no.onclick = () => done(false);
  const btns = document.createElement('div'); btns.className = 'wa-btns'; btns.append(no, yes); c.append(btns);
  document.body.append(c); drums.chime();
  setTimeout(() => { if (c.isConnected) done(false); }, 100_000);
}
function openFriends() {
  dmWith = null; gpWith = null; gpMaking = false;
  $('frTitle').textContent = '👥 我的好友'; $('frBack').hidden = true; $('dmForm').hidden = true;
  $('frBody').innerHTML = '<p class="muted fr-empty">載入中…</p>';
  openSheet('friendPanel');
  net?.send({ t: 'frList' });
}
function drawFriends() {
  const box = $('frBody'); box.innerHTML = '';
  if (!friends.length && !groups.length) {
    box.innerHTML = '<p class="fr-empty">還沒有好友喔。<br><small>點一下島上其他的小動物，按「👥 加好友」，對方同意就成為好友了。</small></p>';
    return;
  }
  // group chats first, then friends
  const gh = document.createElement('div'); gh.className = 'fr-sec';
  gh.innerHTML = `<b>群組</b>`;
  if (friends.length) { const mk = document.createElement('button'); mk.type = 'button'; mk.className = 'chip fr-mk'; mk.textContent = '＋ 建立群組'; mk.onclick = makeGroup; gh.append(mk); }
  box.append(gh);
  if (!groups.length) box.insertAdjacentHTML('beforeend', '<p class="fr-hint">和好友開一個群組，大家一起聊天 🎉</p>');
  for (const g of [...groups].sort((a, b) => b.un - a.un || b.at - a.at)) {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'fr-row';
    row.innerHTML = `<span class="fr-gp">👥</span><span class="fr-who"><b></b><small>${g.m} 位成員</small></span>${g.un ? `<i class="fr-un">${g.un > 9 ? '9+' : g.un}</i>` : ''}<span class="fr-go">💬</span>`;
    row.querySelector('b')!.textContent = g.n;
    row.onclick = () => openGroup(g.g, g.n);
    box.append(row);
  }
  box.insertAdjacentHTML('beforeend', '<div class="fr-sec"><b>好友</b></div>');
  const sorted = [...friends].sort((a, b) => b.un - a.un || +!!b.on - +!!a.on);
  for (const f of sorted) {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'fr-row';
    const here = f.on && f.on === net?.island;
    row.innerHTML = `<span class="fr-dot${f.on ? ' on' : ''}"></span><span class="fr-who"><b></b><small>${f.on ? (here ? '在這座島上' : `在${esc(islandLabel(f.on))}`) : '不在線上'}</small></span>${f.un ? `<i class="fr-un">${f.un > 9 ? '9+' : f.un}</i>` : ''}<span class="fr-go">💬</span>`;
    row.querySelector('b')!.textContent = f.n;
    row.onclick = () => openDm(f.k, f.n);
    box.append(row);
  }
  box.insertAdjacentHTML('beforeend', '<p class="note">私訊和群組只有裡面的人看得到，請友善聊天喔。</p>');
}
/** pick friends (and a name) for a new group; or, inside a group, friends to bring in */
function pickFriends(title: string, go: string, skip: string[], withName: boolean, done: (ks: string[], name: string) => void) {
  gpMaking = true;
  $('frTitle').textContent = title; $('frBack').hidden = false; $('dmForm').hidden = true;
  const box = $('frBody'); box.innerHTML = '';
  const name = document.createElement('input'); name.className = 'gp-name'; name.maxLength = 16; name.placeholder = '群組名稱（例如：夜市吃貨團）';
  if (withName) box.append(name);
  const list = document.createElement('div'); list.className = 'gp-pick';
  const can = friends.filter((f) => !skip.includes(f.k));
  if (!can.length) list.innerHTML = '<p class="fr-hint">沒有可以邀請的好友了</p>';
  for (const f of can) {
    const l = document.createElement('label'); l.className = 'gp-opt';
    const c = document.createElement('input'); c.type = 'checkbox'; c.value = f.k;
    const t = document.createElement('span'); t.textContent = f.n;
    l.append(c, t); list.append(l);
  }
  const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'gp-go'; ok.textContent = go;
  ok.onclick = () => {
    const ks = [...list.querySelectorAll<HTMLInputElement>('input:checked')].map((c) => c.value);
    if (!ks.length) { toast('至少選一位好友喔'); return; }
    done(ks, name.value.trim()); ok.disabled = true;
  };
  box.append(list, ok);
}
function makeGroup() {
  pickFriends('👥 建立群組', '建立群組', [], true, (ks, name) => { net?.send({ t: 'gpNew', name, ks: ks.slice(0, 19) }); toast('建立中…'); });
}
function openGroup(g: string, n: string) {
  dmWith = null; gpMaking = false;
  gpWith = { g, n, owner: false, mine: '', members: [], list: [] };
  $('frTitle').textContent = `👥 ${n}`; $('frBack').hidden = false; $('dmForm').hidden = false;
  ($('dmInput') as HTMLInputElement).placeholder = '傳訊息到群組…';
  $('frBody').innerHTML = '<p class="muted fr-empty">載入中…</p>';
  const gr = groups.find((x) => x.g === g);
  if (gr?.un) { setUnread(unreadAll - gr.un); gr.un = 0; }
  net?.send({ t: 'gmLoad', g });
  if (!matchMedia('(pointer: coarse)').matches) $('dmInput').focus();
}
function drawGroup() {
  const gv = gpWith; if (!gv) return;
  $('frTitle').textContent = `👥 ${gv.n}（${gv.members.length}）`;
  const box = $('frBody'); box.innerHTML = '';
  const log = document.createElement('div'); log.className = 'dm-log';
  if (!gv.list.length) log.innerHTML = '<p class="fr-empty">群組開好了，跟大家打聲招呼吧 👋</p>';
  let lastDay = '';
  for (const d of gv.list) {
    const day = new Date(d.at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
    if (day !== lastDay) { log.insertAdjacentHTML('beforeend', `<div class="dm-day">${day}</div>`); lastDay = day; }
    const b = document.createElement('div'); b.className = `dm-msg${d.me ? ' me' : ''}`;
    const col = document.createElement('div'); col.className = 'dm-col';
    if (!d.me) { const who = document.createElement('em'); who.textContent = d.n; col.append(who); }
    const t = document.createElement('span'); t.textContent = d.text; col.append(t);
    const tm = document.createElement('small'); tm.textContent = new Date(d.at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
    b.append(col, tm); log.append(b);
  }
  box.append(log);
  // who's in it; the one who made it can take people out
  const mem = document.createElement('details'); mem.className = 'gp-mem';
  mem.innerHTML = `<summary>成員 ${gv.members.length} 位・管理群組</summary>`;
  const chips = document.createElement('div'); chips.className = 'gp-chips';
  for (const x of gv.members) {
    const c = document.createElement('span'); c.className = 'gp-chip'; c.textContent = x.k === gv.mine ? `${x.n}（我）` : x.n;
    if (gv.owner && x.k !== gv.mine) {
      const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = '×'; rm.setAttribute('aria-label', `請 ${x.n} 離開`);
      rm.onclick = () => { if (confirm(`請「${x.n}」離開群組？`)) net?.send({ t: 'gpLeave', g: gv.g, k: x.k }); };
      c.append(rm);
    }
    chips.append(c);
  }
  const acts = document.createElement('div'); acts.className = 'gp-acts';
  button(acts, '＋ 邀請好友', () => pickFriends(`👥 邀請到「${gv.n}」`, '邀請', gv.members.map((x) => x.k), false, (ks) => {
    // one at a time, a little apart (the server slows down group changes)
    ks.slice(0, 20 - gv.members.length).forEach((k, i) => setTimeout(() => net?.send({ t: 'gpAdd', g: gv.g, k }), i * 1700));
    toast('邀請中…'); openGroup(gv.g, gv.n);
  }), 'chip');
  button(acts, '改名', () => { const n = prompt('新的群組名稱', gv.n)?.trim(); if (n) net?.send({ t: 'gpName', g: gv.g, name: n.slice(0, 16) }); }, 'chip');
  button(acts, '離開群組', () => { if (confirm(`離開「${gv.n}」？`)) { net?.send({ t: 'gpLeave', g: gv.g }); openFriends(); } }, 'chip warn');
  mem.append(chips, acts);
  box.append(mem);
  log.scrollTop = log.scrollHeight;
}
function gotGm(m: { g: string; gn: string; k: string; n: string; me: boolean; text: string; at: number }) {
  if (gpWith?.g === m.g && !$('friendPanel').hidden) {
    gpWith.list = [...gpWith.list, { k: m.k, n: m.n, me: m.me, text: m.text, at: m.at }].slice(-80); drawGroup();
    if (!m.me) net?.send({ t: 'gmLoad', g: m.g });
    return;
  }
  if (m.me) return;
  const gr = groups.find((x) => x.g === m.g); if (gr) gr.un++;
  setUnread(unreadAll + 1);
  const t = document.createElement('div'); t.className = 'card dm-toast';
  const who = document.createElement('b'); who.textContent = `👥 ${m.gn}・${m.n}`;
  const tx = document.createElement('span'); tx.textContent = m.text.length > 40 ? m.text.slice(0, 40) + '…' : m.text;
  t.append(who, tx);
  t.onclick = () => { t.remove(); openFriends(); openGroup(m.g, m.gn); };
  document.querySelector('.dm-toast')?.remove();
  document.body.append(t); drums.chime();
  setTimeout(() => t.remove(), 8000);
}
function openDm(k: string, n: string) {
  dmWith = { k, n }; dmLog = [];
  $('frTitle').textContent = `💬 ${n}`; $('frBack').hidden = false; $('dmForm').hidden = false;
  ($('dmInput') as HTMLInputElement).placeholder = '傳私訊給好友…';
  $('frBody').innerHTML = '<p class="muted fr-empty">載入中…</p>';
  const f = friends.find((x) => x.k === k);
  if (f?.un) { setUnread(unreadAll - f.un); f.un = 0; }
  net?.send({ t: 'dmLoad', k });
  if (!matchMedia('(pointer: coarse)').matches) $('dmInput').focus();
}
function drawDm() {
  const box = $('frBody'); box.innerHTML = '';
  const log = document.createElement('div'); log.className = 'dm-log';
  if (!dmLog.length) log.innerHTML = `<p class="fr-empty">跟 ${esc(dmWith?.n ?? '')} 打聲招呼吧 👋</p>`;
  let lastDay = '';
  for (const d of dmLog) {
    const day = new Date(d.at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
    if (day !== lastDay) { log.insertAdjacentHTML('beforeend', `<div class="dm-day">${day}</div>`); lastDay = day; }
    const b = document.createElement('div'); b.className = `dm-msg${d.me ? ' me' : ''}`;
    const t = document.createElement('span'); t.textContent = d.text;
    const tm = document.createElement('small'); tm.textContent = new Date(d.at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
    b.append(t, tm); log.append(b);
  }
  box.append(log);
  const del = document.createElement('button'); del.type = 'button'; del.className = 'fr-del'; del.textContent = '解除好友';
  del.onclick = () => {
    if (!dmWith || !confirm(`解除和「${dmWith.n}」的好友關係？\n你們的私訊紀錄也會一起刪掉。`)) return;
    net?.send({ t: 'frDel', k: dmWith.k }); toast(`已解除和 ${dmWith.n} 的好友關係`); openFriends();
  };
  box.append(del);
  log.scrollTop = log.scrollHeight;
}
function gotDm(m: { k: string; me: boolean; text: string; at: number; n?: string }) {
  if (dmWith?.k === m.k && !$('friendPanel').hidden) {
    dmLog = [...dmLog, { me: m.me, text: m.text, at: m.at }].slice(-60); drawDm();
    // reading it here: the store marks it read when the conversation's loaded next, so keep that in step
    if (!m.me) net?.send({ t: 'dmLoad', k: m.k });
    return;
  }
  if (m.me) return;
  const f = friends.find((x) => x.k === m.k); if (f) f.un++;
  setUnread(unreadAll + 1);
  const t = document.createElement('div'); t.className = 'card dm-toast';
  const who = document.createElement('b'); who.textContent = `💬 ${m.n ?? f?.n ?? '好友'}`;
  const tx = document.createElement('span'); tx.textContent = m.text.length > 40 ? m.text.slice(0, 40) + '…' : m.text;
  t.append(who, tx);
  t.onclick = () => { t.remove(); openFriends(); openDm(m.k, m.n ?? f?.n ?? '好友'); };
  document.querySelector('.dm-toast')?.remove();
  document.body.append(t); drums.chime();
  setTimeout(() => t.remove(), 8000);
}
$('btnFriends').onclick = () => { $('btnMore').setAttribute('aria-expanded', 'false'); $('btnMore').closest('.open')?.classList.remove('open'); openFriends(); };
$('frBack').onclick = () => { if (gpMaking && gpWith) openGroup(gpWith.g, gpWith.n); else openFriends(); };
($('dmForm') as HTMLFormElement).onsubmit = (e) => {
  e.preventDefault();
  const inp = $('dmInput') as HTMLInputElement, text = inp.value.trim();
  if (!text || (!dmWith && !gpWith)) return;
  if (gpWith) net?.send({ t: 'gm', g: gpWith.g, text: text.slice(0, 200) });
  else if (dmWith) net?.send({ t: 'dm', k: dmWith.k, text: text.slice(0, 200) });
  inp.value = '';
};

// tap another chick to open its card
let downAt = { x: 0, y: 0, t: 0 };
canvas.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY, t: performance.now() }));
canvas.addEventListener('pointerup', (e) => {
  if (!me || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8 || performance.now() - downAt.t > 400) return;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const targets = [...remotes.values()].filter((r) => r.chick.root.visible).map((r) => r.chick.hitTarget);
  const hit = ray.intersectObjects([...targets, ...npcs.list.map((n) => n.chick.hitTarget)], false)[0];
  if (hit?.object.userData.npcId) {
    const n = npcs.byId(hit.object.userData.npcId);
    if (n && Math.hypot(n.chick.root.position.x - me.x, n.chick.root.position.z - me.z) < 8) npcs.talk(n, t, fx);
    else if (n) toast(`走近一點，就能跟${n.def.name}聊天`);
  } else if (hit) openPlayerCard(hit.object.userData.playerId);
});

// ---------------------------------------------------------------------------
// Interactions
// ---------------------------------------------------------------------------
const BAND_LABEL: Record<string, string> = Object.fromEntries(BAND.map((b) => [b.id, b.label]));
const ACTION_LABEL: Record<Spot['kind'], string> = { fish: '坐下釣魚', play: '演奏', drum: '打鼓', sleep: '睡覺', massage: '按摩', sit: '坐下', shop: '點餐', ride: '搭乘', drive: '騎機車' };
const RIDE_LABEL: Record<string, string> = { ...Object.fromEntries(Array.from({ length: SWAN.boats }, (_, k) => [[`swan${k}`, '划天鵝船 🦢'], [`swan${k}p`, '坐上天鵝船 🦢']]).flat()), banana: '坐香蕉船 🍌', wheel: '坐摩天輪', carousel: '坐旋轉木馬', tramN: '搭小電車', tramE: '搭小電車', tramS: '搭小電車', tramW: '搭小電車' };
/** is the train at this station right now? (its middle car lines up with the platform) */
const tramHere = (s: Spot) => { const p = tramPoint(sharedNow(), 1); return Math.hypot(p.x - s.x, p.z - s.z) < 6; };
let nearSpot: Spot | null = null;
let nearNpc: Npc | null = null;
let nearBoard = false;
let nearShrine: 'pray' | 'omikuji' | null = null;
let nearJobs = false; // (at the errand board)
let nearUse: { id: string; kind: string; x: number; z: number; ry: number; y: number } | null = null; // (something of your home's to use)
let nearDoor: 'in' | 'out' | 'gym' | 'lift' | null = null;
/** at a house door in 小雞村: whose (or nobody's) */
let nearHouse: { owner: Owner | null; first: boolean; plot: number } | null = null;
/** in 小雞家具行, beside a piece on show */
let nearFurn: FurnitureId | null = null;
/** at the circuit, in front of one of the cars' garages */
let nearCar: string | null = null;
let nearSwim: 'join' | 'leave' | 'stroke' | null = null;
/** a shop door: into the shop from the street, or back out */
let nearDive: 'dive' | 'up' | string | null = null;
let nearClover: number | null = null;
// four-leaf clovers in the grass: grown once the world is up, only where nothing stands
let clovers: Clovers | null = null;
// how to find them: the 🍀 chip top left shows today's count (tap it to hear how), and walking
// near one that's still hidden says so (not too often)
const CLOVER_HOW = '🍀 每天草地上藏著幾片四葉幸運草，會一閃一閃發光✨ 在草地上走走看，靠近閃光的地方，按「摘幸運草」就能收集！每天會換地方長新的';
$('btnClover').addEventListener('click', () => openAlbum());
// ---- 今日任務: three a day, ticked off by the island as you do them ----
let questNow: Extract<ServerMsg, { t: 'quests' }> | null = null;
function gotQuests(m: Extract<ServerMsg, { t: 'quests' }>) {
  const first = !questNow;
  questNow = m;
  const b = $('btnQuest'), n = m.list.filter((q) => m.done.includes(q)).length;
  b.hidden = false; $('questAmt').textContent = `${n}/${m.list.length}`; b.classList.toggle('done', n === m.list.length);
  if (!$('questPanel').hidden) drawQuests();
  if (m.just && me) {
    const d = QUESTS[m.just.q as QuestId];
    b.classList.remove('gain'); void b.offsetWidth; b.classList.add('gain');
    drums.chime(); juice.ring(me.chick.root.position.clone().setY(0.4), '#ffd23f', 2.2);
    for (let k = 0; k < 8; k++) fx.spawn(['⭐', '✨', '🪙'][k % 3], '#ffd447', new THREE.Vector3(me.x, 2.3, me.z), new THREE.Vector3(Math.cos(k) * 1.1, 1.5, Math.sin(k) * 1.1), 1.6, 0.9);
    toast(`📋 任務完成：${d?.label ?? ''}！零用錢 +${m.just.pay.toLocaleString()}`, 3200);
    if (m.just.bonus) setTimeout(() => { toast(`🎉 今天三個任務都做完了！加碼零用錢 +${m.just!.bonus.toLocaleString()}${m.streak > 1 ? `・連續 ${m.streak} 天 🔥` : ''}`, 4200); drums.chime(); }, 1800);
    void exchange.refreshWallet();
  } else if (first && n < m.list.length && !store.get<boolean>(`chick.questSeen.${m.day}`, false)) {
    // the first time today: say what's waiting
    store.set(`chick.questSeen.${m.day}`, true);
    setTimeout(() => toast('📋 今天的任務來了！點左上角的 📋 看看要做什麼', 4200), 4000);
  }
}
function drawQuests() {
  if (!questNow) return;
  const m = questNow;
  $('questList').innerHTML = m.list.map((q) => { const d = QUESTS[q as QuestId], done = m.done.includes(q); return d ? `<li class="${done ? 'done' : ''}"><span class="qi">${done ? '✅' : d.icon}</span><div><b>${d.label}</b><small>${d.hint}</small></div><span class="qp">${done ? '完成' : '+3,000'}</span></li>` : ''; }).join('');
  const left = m.list.filter((q) => !m.done.includes(q)).length;
  const next = QUEST.allBonus + QUEST.streakStep * (Math.min(m.streak + (left ? 1 : 0), QUEST.streakMax) - 1);
  drawEvents();
  $('questStreak').textContent = left ? `三個都做完再加 ${next.toLocaleString()} 零用錢${m.streak ? `・目前連續 ${m.streak} 天 🔥` : ''}` : `今天全部完成！連續 ${m.streak} 天 🔥 明天再來喔`;
}
$('btnQuest').addEventListener('click', () => { drawQuests(); drawEvents(); openSheet('questPanel'); tutQuest = true; });
// ---- 島上時間表: the day's events on Taiwan time (with ?hour= for a look at another hour) ----
const evShift = sky.override !== null ? (sky.override * 60 - twMinute(Date.now()) + 1440) % 1440 : 0;
const evMinute = () => (twMinute(sharedNow() * 1000) + evShift) % 1440;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fireworks = new Fireworks(scene, { x: (NIGHT_MARKET.x0 + NIGHT_MARKET.x1) / 2, z: NIGHT_MARKET.z });
const evTold = new Set<string>();
let evAt = 0;
function eventTick(dt: number) {
  const m = evMinute();
  fireworks.update(dt, eventOn('fireworks', m));
  fishing.rush = eventOn('fishrush', m);
  if (performance.now() - evAt < 3000 || !me) return;
  evAt = performance.now();
  // told once each: ten minutes before, and when it starts
  for (const e of ISLAND_EVENTS) {
    const soon = m >= e.from - 10 && m < e.from, on = m >= e.from && m < e.to, k = `${e.id}:${on ? 'on' : 'soon'}`;
    if ((soon || on) && !evTold.has(k) && !evTold.has(`${e.id}:on`)) { evTold.add(k); toast(on ? `${e.icon} ${e.name}開始了！${e.desc}（到 ${hm(e.to)}）` : `${e.icon} ${e.name}再 ${e.from - m} 分鐘就開始`, 4500); if (on) drums.chime(); }
  }
  // the chip says what's on now
  const live = ISLAND_EVENTS.find((e) => m >= e.from && m < e.to), b = $('btnQuest');
  b.dataset.ev = live?.icon ?? '';
}
function drawEvents() {
  const m = evMinute();
  let box = document.getElementById('eventList');
  if (!box) { box = document.createElement('div'); box.id = 'eventList'; box.className = 'ev-list'; $('questPanel').append(box); }
  box.innerHTML = `<h3>🕐 今天的活動</h3><ul>${ISLAND_EVENTS.map((e) => { const on = m >= e.from && m < e.to, past = m >= e.to; return `<li class="${on ? 'on' : past ? 'past' : ''}"><span class="et">${hm(e.from)}</span><span class="ei">${e.icon}</span><div><b>${e.name}</b><small>${e.desc}</small></div>${on ? `<button class="ev-go" data-ev="${e.id}">進行中・帶我去</button>` : `<span class="es">${past ? '已結束' : `${hm(e.from)}–${hm(e.to)}`}</span>`}</li>`; }).join('')}</ul>`;
  box.querySelectorAll<HTMLButtonElement>('.ev-go').forEach((btn) => btn.onclick = () => {
    const e = ISLAND_EVENTS.find((x) => x.id === btn.dataset.ev)!, p = e.where();
    openSheet(null); if (tutStep() === null && !errands.job) { errands.setGuide({ x: p.x, z: p.z, r: 2, icon: e.icon }); minimap.target = { x: p.x, z: p.z }; evGuide = e.id; }
    toast(`${e.icon} 跟著光柱走，或點右上的地圖直接過去`, 3000);
  });
}
let evGuide: string | null = null;
// (the column goes when you get there, or when the event's over)
setInterval(() => { if (evGuide && me && tutStep() === null) { const e = ISLAND_EVENTS.find((x) => x.id === evGuide); if (e) guideArrow(e.where()); } }, 250);
setInterval(() => { if (!evGuide || !me) return; const e = ISLAND_EVENTS.find((x) => x.id === evGuide)!, p = e.where(), m = evMinute(); if (Math.hypot(me.x - p.x, me.z - p.z) < 4 || m >= e.to || m < e.from) { evGuide = null; if (tutStep() === null) { errands.setGuide(null); guideArrow(null); } if (!errands.job) minimap.target = null; } }, 1000);
// ---- 新手教學: the first ten minutes, a step at a time. Each is ticked off by doing it; a column of
// light and a pin on the map show where to go; it's kept on this device and can be skipped ----
let tutSipped = false, tutQuest = false, tutFrom: { x: number; z: number } | null = null, tutShown = -1;
// (the step you're on, kept on this device; read once, not every frame)
let tutK: number | null = store.get<number | null>('chick.tut', null);
const tutSet = (k: number) => { tutK = k; store.set('chick.tut', k); };
/** the nearest stall selling something to drink, out in the open (not the store's fridge) */
function tutStall() {
  if (!me) return null;
  let best: (typeof SPOTS)[number] | null = null, bd = Infinity;
  for (const s of SPOTS) {
    if (s.kind !== 'shop' || PAY_AT_COUNTER.includes(s.id) || s.id === 'store' || shopRoomAt(s.x, s.z) || roomAt(s.x, s.z)) continue;
    if (!SHOPS[s.id]?.items.some((i) => ITEMS[i]?.kind === 'drink' && ITEM_PRICE[i])) continue;
    const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < bd) { bd = d; best = s; }
  }
  return best;
}
const TUT: { title: string; text: () => string; where: () => { x: number; z: number; r: number; icon: string } | null; done: () => boolean }[] = [
  { title: '走走看 🐾', text: () => (isTouch ? '推左下角的搖桿，走進前面地上發光的黃色圈圈（有光柱往上照，小地圖上也有標記）' : '用 WASD 或方向鍵，走進前面地上發光的黃色圈圈（有光柱往上照，按住 Shift 跑步）'),
    // (a few steps ahead of where the camera looks, leaning toward the drink stall: on the screen, near)
    where: () => {
      const s = tutStall(); if (!me || !s) return null;
      if (!tutFrom) {
        const fx = me.x - camera.position.x, fz = me.z - camera.position.z, fl = Math.hypot(fx, fz) || 1, sx = s.x - me.x, sz = s.z - me.z, sl = Math.hypot(sx, sz) || 1;
        let dx = (fx / fl) * 0.7 + (sx / sl) * 0.3, dz = (fz / fl) * 0.7 + (sz / sl) * 0.3; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
        // (not into a wall or a tree: step back until it's clear)
        for (let d = 6.5; d >= 2.5; d -= 1) { const x = me.x + dx * d, z = me.z + dz * d, c = collide(x, z); if (Math.hypot(c.x - x, c.z - z) < 0.05) { tutFrom = { x, z }; break; } }
        tutFrom ??= { x: me.x + dx * 2.5, z: me.z + dz * 2.5 };
      }
      return { ...tutFrom, r: 1.6, icon: '🐾' };
    },
    done: () => !!me && !!tutFrom && Math.hypot(me.x - tutFrom.x, me.z - tutFrom.z) < 1.8 },
  { title: '買一杯飲料 🧋', text: () => '走到光柱那裡的攤位，按右下的大按鈕，挑一杯喜歡的。錢從左上角的 👛 零用錢扣',
    where: () => { const s = tutStall(); return s ? { x: s.x, z: s.z, r: 1.4, icon: '🧋' } : null; },
    done: () => !!me?.item && ITEMS[me.item]?.kind !== 'keep' && !(unpaid && me.item === unpaid) },
  { title: '喝一口 😋', text: () => '按右下的「喝一口」。邊走邊喝也可以，喝完手上就空了', where: () => null, done: () => tutSipped },
  { title: '看看今日任務 📋', text: () => `點左上角的 📋。每天三個任務，做完一個有 ${QUEST.pay.toLocaleString('en-US')} 零用錢，三個全做完還有加碼`, where: () => null, done: () => tutQuest },
  { title: '去跑腿站 📦', text: () => '跟著光柱去老街路口的跑腿站。接一趟跑腿，把東西送到就能賺零用錢', where: () => ({ x: JOB_BOARD.x, z: JOB_BOARD.z, r: 1.8, icon: '📦' }),
    done: () => !!me && Math.hypot(me.x - JOB_BOARD.x, me.z - JOB_BOARD.z) < 3.5 },
];
/** an arrow at the edge of the screen pointing to where you're to go, with how far, when it isn't
 *  on the screen (or is a way off): the guide's column can be behind you or under the buttons */
const _ga = new THREE.Vector3();
function guideArrow(p: { x: number; z: number } | null) {
  const el = $('guideArrow');
  if (!p || !me) { el.hidden = true; return; }
  const d = Math.hypot(p.x - me.x, p.z - me.z);
  _ga.set(p.x, groundHeight(p.x, p.z) + 1, p.z).project(camera);
  const behind = _ga.z > 1, onScreen = !behind && Math.abs(_ga.x) < 0.8 && _ga.y > -0.75 && _ga.y < 0.6;
  if (onScreen && d < 30) { el.hidden = true; return; }
  let x = behind ? -_ga.x : _ga.x, y = behind ? -_ga.y : _ga.y;
  const k = 0.82 / Math.max(Math.abs(x), Math.abs(y) / 0.78, 1e-3); if (k < 1 || behind) { x *= k; y *= k; }
  x = Math.max(-0.82, Math.min(0.82, x)); y = Math.max(-0.7, Math.min(0.55, y));
  el.hidden = false;
  el.style.left = `${((x + 1) / 2) * innerWidth}px`; el.style.top = `${((1 - y) / 2) * innerHeight}px`;
  (el.firstElementChild as HTMLElement).style.transform = `rotate(${Math.atan2(-y, x)}rad)`; // (➜ points right; the screen's y runs down)
  (el.lastElementChild as HTMLElement).textContent = `${Math.round(d)} 公尺`;
}
function tutStart(again = false) { if (again) { tutSet(0); tutFrom = null; tutSipped = false; tutQuest = false; } if (tutK === 0) { tutShown = -1; tutTick(); } }
function tutStep() { return typeof tutK === 'number' && tutK >= 0 && tutK < TUT.length ? tutK : null; }
function tutTick() {
  const k = tutStep(), el = $('tutHud');
  if (k === null || !me || !$('hud') || document.querySelector('.card.tips')) { if (!el.hidden && !el.classList.contains('done')) { el.hidden = true; errands.setGuide(null); } return; }
  const s = TUT[k];
  if (s.done()) {
    tutSet(k + 1); drums.chime(); juice.ring(me.chick.root.position.clone().setY(0.3), '#ffd23f', 1.8);
    if (k + 1 >= TUT.length) return tutFinish();
    return;
  }
  const w = s.where();
  if (tutShown !== k) {
    tutShown = k; el.hidden = false; el.classList.remove('done');
    $('tutStep').textContent = `新手教學 ${k + 1} / ${TUT.length}`; $('tutTitle').textContent = s.title; $('tutText').textContent = s.text();
  }
  errands.setGuide(errands.job ? null : w); if (!errands.job) { minimap.target = w; if (w) errands.update(performance.now() / 1000); }
  guideArrow(errands.job ? null : w);
}
function tutFinish() {
  guideArrow(null);
  tutSet(TUT.length); errands.setGuide(null); if (!errands.job) minimap.target = null;
  const el = $('tutHud'); el.hidden = false; el.classList.add('done');
  $('tutStep').textContent = '新手教學完成 🎉'; $('tutTitle').textContent = '你已經會玩了！';
  $('tutText').textContent = '接下來：在跑腿站接任務賺零用錢、做完今天的 📋 任務，存錢買家具布置自己的家。點右上的地圖可以快速去別的地方喔！';
  ($('btnTutSkip') as HTMLButtonElement).textContent = '好';
  if (me) for (let k = 0; k < 14; k++) fx.spawn(['🎉', '✨', '⭐', '🐥'][k % 4], '#ffd447', new THREE.Vector3(me.x, 2.4, me.z), new THREE.Vector3(Math.cos(k) * 1.4, 1.8, Math.sin(k) * 1.4), 1.8, 1);
  drums.chime();
  setTimeout(() => { el.hidden = true; el.classList.remove('done'); }, 14000);
}
$('btnTutAgain').addEventListener('click', () => { openSheet(null); tutStart(true); });
// (the opening plays before the character screen: back there, with ?intro)
$('btnIntroAgain').addEventListener('click', () => { const q = new URLSearchParams(location.search); q.set('intro', ''); location.search = q.toString(); });
$('btnTutSkip').addEventListener('click', () => { guideArrow(null); const el = $('tutHud'); el.hidden = true; if (!el.classList.contains('done')) tutSet(TUT.length); el.classList.remove('done'); errands.setGuide(null); if (!errands.job) minimap.target = null; });
let cloverHintAt = -1e9, cloverShown = '', cloverTipAt = 0;
function cloverHint(t: number) {
  if (!clovers || !me) return;
  const p = clovers.progress(), txt = `${p.got}/${p.of}`, b = $('btnClover');
  if (b.hidden && p.of) { b.hidden = false; cloverTipAt = t + 9; }
  // the first time, once you're out walking about (not mid-song or mid-game), say how it works
  if (cloverTipAt && t > cloverTipAt && me.activity === 'idle' && !me.spot && !store.get('chick.cloverTip', false)) { store.set('chick.cloverTip', true); cloverTipAt = 0; toast(CLOVER_HOW, 6500); }
  if (txt !== cloverShown) { $('cloverAmt').textContent = txt; b.classList.toggle('done', p.got >= p.of && p.of > 0); if (cloverShown) { b.classList.remove('gain'); void b.offsetWidth; b.classList.add('gain'); } cloverShown = txt; }
  if (me.activity !== 'idle' || t - cloverHintAt < 45) return;
  const d = clovers.nearest(me.x, me.z);
  if (d < 7 && d > 1.4) { cloverHintAt = t; toast('🍀 附近有東西在閃閃發光……是幸運草嗎？走過去找找看！', 3200); }
}
const cloverOk = (x: number, z: number) => !inZone(x, z, 1.5) && !onPath(x, z, 1.2) && Math.abs(groundHeight(x, z)) < 0.02
  && !TREES.some((tr) => Math.hypot(tr.x - x, tr.z - z) < 2.2) && !SPOTS.some((sp) => Math.hypot(sp.x - x, sp.z - z) < 3) && !BENCHES.some((b) => Math.hypot(b.x - x, b.z - z) < 2.5)
  && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => { const c = collide(x + dx, z + dz); return Math.hypot(c.x - x - dx, c.z - z - dz) < 0.01; });
let nearPortal: { shop: string; to: { x: number; z: number; ry: number; cam?: number }; msg: string } | null = null;
let debugLook: number[] | null = null; // debug: a fixed camera aimed at a point, for close-up checks
let camTurn: { ry: number; t: number; dist?: number; h?: number } | null = null; // swing the camera round to the chick's face
controls.addEventListener('start', () => (camTurn = null));

/** where a ride seat is right now; a swan boat with one rider has them sit in the middle of the bench */
function seatPose(spot: string, t: number) {
  const p = ridePose(spot, t), m = /^swan-(\d+)$/.exec(spot);
  if (!p || !m) return p;
  const mate = `swan-${Number(m[1]) ^ 1}`;
  if (me?.spot === mate || [...remotes.values()].some((r) => r.p.spot === mate)) return p;
  const q = ridePose(mate, t);
  return q ? { ...p, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 } : p;
}
function occupied(spot: Spot) {
  if (spot.seats) {
    let n = 0;
    for (const r of remotes.values()) if (r.p.spot?.startsWith(`${spot.id}-`)) n++;
    return n >= spot.seats;
  }
  for (const r of remotes.values()) if (r.p.spot === spot.id) return true;
  return false;
}

function standUp() {
  if (!me || me.activity === 'idle') return;
  if (me.spot?.startsWith('car:')) { net?.send({ t: 'race', k: 'leave' }); setTimeout(toShuttle, 250); return; }
  let stepOff = false;
  const boat = swanSpot(me.spot);
  swanHome = false;
  if (hoop.active || mg.open) { hoop.stop(); mg.close(); }
  if (boat) {
    // off a swan: only from beside the jetty, up onto its planks (the boat is then tied up again)
    if (swans.fromJetty(boat.k) > 2.3) { toast('划回碼頭旁邊才能下船喔 🦢'); return; }
    const st = swans.stepOff(boat.k);
    me.x = st.x; me.z = st.z; me.chick.blend = 0.9; stepOff = true; me.chick.boat = null; me.chick.pedal = 0;
    me.chick.root.rotation.set(0, me.chick.root.rotation.y, 0);
  } else if (me.activity === 'drive' && me.spot) {
    if (isAuto(me.spot) && Math.abs(carV) > 1.5) { toast('先踩煞車把車停下來，再下車喔 🚗', 2000); return; } // (nobody steps out of a moving car)
    parkScooter(me.spot, { x: me.x, z: me.z, ry: me.ry }); // park right here
    // (and tell the server exactly where first: it parks it where it last heard from you)
    net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry });
    // and step off beside it, not stand inside it: to the left (the side the stand is on)
    // unless something is parked or standing there, then to the right
    const own = me.spot, wide = isAuto(own) ? 1.95 : 1.0; // (out of a car's door, clear of its side)
    if (isAuto(own)) { radio.off(); music.duck(false); carV = 0; }
    const sides = [1, -1].map((sd) => {
      const c = { x: me!.x + Math.cos(me!.ry) * wide * sd, z: me!.z - Math.sin(me!.ry) * wide * sd };
      const free = Math.min(3, ...SPOTS.filter((q) => q.kind === 'drive' && q.id !== own).map((q) => Math.hypot(q.x - c.x, q.z - c.z)));
      const ok = collide(c.x, c.z);
      return { ...ok, score: free - Math.hypot(ok.x - c.x, ok.z - c.z) * 2 + (sd > 0 ? 0.3 : 0) };
    }).sort((a, b) => b.score - a.score);
    me.x = sides[0].x; me.z = sides[0].z; me.chick.blend = 0.9; stepOff = true;
  }
  if (parseHomeSeat(me.spot)) { me.x += Math.sin(me.ry) * 0.85; me.z += Math.cos(me.ry) * 0.85; me.chick.blend = 0.9; stepOff = true; } // (up off the seat, a step out in front of it)
  if (me.activity === 'ride') {
    if (me.spot?.startsWith('tram-')) { const k = (TRAM.r - 3) / TRAM.r; me.x *= k; me.z *= k; } // step off towards the island
    else { const s = spotOf(me.spot) ?? nearSpot; if (s) { me.x = s.x; me.z = s.z; } }
    me.chick.blend = 0.9;
  }
  me.activity = 'idle'; me.spot = null; me.chick.activity = 'idle';
  net?.send({ t: 'act', a: 'idle' });
  if (stepOff) { net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry }); lastSent = { x: me.x, z: me.z, ry: me.ry }; }
}

/** dive off the pier, come back up the anchor rope, or open a treasure chest on the sea floor */
function dive(what: string) {
  if (!me) return;
  if (what === 'dive') {
    if (!me.chick.wear) return toast('要先換上泳衣才能潛水喔（碼頭旁的潛水店可以換）');
    ev('dive');
    return goTo(reefEntry, '噗通！潛進珊瑚礁海底了 🐠 找找看三個寶箱在哪裡');
  }
  if (what === 'books') return openBooks();
  if (what === 'slide' || what === 'seaslide') {
    if (!me.chick.wear) return toast(what === 'seaslide' ? '要先換上泳衣才能溜滑梯喔（潛水店或運動中心泳衣店都有）' : '要先換上泳衣才能溜滑梯喔');
    slideSea = what === 'seaslide';
    slideT = 0; me.chick.activity = 'sit'; drums.chime(); ev('slide'); // sit down and go, feet first
    return;
  }
  if (what === 'up') {
    const p = dockAt(DOCK.len - 3, 0);
    return goTo({ x: p.x, z: p.z, ry: Math.atan2(-DOCK.dir.x, -DOCK.dir.z) }, '浮上水面，回到碼頭了！');
  }
  const r = reef.open(what, fx);
  if ('wait' in r) return toast(`這個寶箱空空的，${r.wait} 秒後再來看看吧`);
  toast(`${r.t.emoji} 找到了「${r.t.name}」！${r.first ? '（新收藏！）' : ''} 寶物收藏 ${r.found}/${TREASURES.length}`);
  ev('treasure');
  if (r.letter) logChat(null, `瓶中信寫著：${r.letter}`);
  drums.chime();
}

// the picture-book reader: pick a book, then turn the pages
let reading: { book: (typeof BOOKS)[number]; page: number } | null = null;
function showPage() {
  if (!reading) return;
  const { book, page } = reading;
  $('bookTitle').textContent = `${book.emoji} ${book.title}`;
  $('bookEmoji').textContent = page === 0 ? book.emoji : '';
  $('bookText').textContent = book.pages[page];
  $('bookPage').style.background = page === 0 ? book.cover : '#fffaf0';
  $('bookPage').style.color = page === 0 ? book.ink : '#4a3426';
  $('bookNo').textContent = `${page + 1} / ${book.pages.length}`;
  $<HTMLButtonElement>('bookPrev').disabled = page === 0;
  $('bookNext').textContent = page === book.pages.length - 1 ? '讀完了 ✨' : '下一頁 →';
}
function openBooks() {
  reading = null;
  $('bookTitle').textContent = '挑一本繪本';
  $('bookList').hidden = false; $('bookRead').hidden = true;
  const list = $('bookList'); list.innerHTML = '';
  for (const bk of BOOKS) {
    const b = button(list, '', () => { ev('book'); reading = { book: bk, page: 0 }; list.hidden = true; $('bookRead').hidden = false; showPage(); });
    b.style.background = bk.cover; b.style.color = bk.ink;
    const e = document.createElement('b'); e.textContent = bk.emoji; b.append(e, document.createTextNode(bk.title));
  }
  openSheet('bookPanel');
}
$('bookPrev').onclick = () => { if (reading && reading.page > 0) { reading.page--; showPage(); } };
$('bookNext').onclick = () => {
  if (!reading) return;
  if (reading.page < reading.book.pages.length - 1) { reading.page++; showPage(); return; }
  toast(`讀完《${reading.book.title}》了！`); openBooks();
};
$('bookBack').onclick = () => openBooks();

/** holding a goldfish by the goldfish pool: you can let it go back where it came from (not the sea: it's a freshwater fish) */
const FISH_POOL = STALLS.find((st) => st.id === 'nm-fish')!;
const atFishPool = () => !!me && me.item === 'goldfish' && me.activity === 'idle' && Math.hypot(me.x - FISH_POOL.x, me.z - (FISH_POOL.z + (FISH_POOL.z < 0 ? 1.2 : -1.2))) < 2.6;
function releaseGoldfish() {
  if (!me) return;
  me.item = null; me.chick.setItem(null); net?.send({ t: 'item', item: null });
  const px = FISH_POOL.x, pz = FISH_POOL.z + (FISH_POOL.z < 0 ? 0.6 : -0.6);
  for (let k = 0; k < 10; k++) fx.spawn(k % 3 ? '∘' : '💧', '#bfe9ff', new THREE.Vector3(px + Math.cos(k) * 0.3, 0.5, pz + Math.sin(k) * 0.3), new THREE.Vector3(Math.cos(k) * 0.8, 1.4 + (k % 3) * 0.3, Math.sin(k) * 0.8), 0.9, 0.7);
  fx.spawn('♥', '#ff7aa8', new THREE.Vector3(px, 0.8, pz), new THREE.Vector3(0, 1.2, 0), 1.6, 1.2);
  toast('噗通～金魚游回池子了，掰掰 👋🐟');
  ev('release');
}

function primaryAction() {
  if (!me) return;
  drums.unlock();
  if (nearMyPut() && $('btnAction').textContent?.startsWith('拿起')) { net?.send({ t: 'put', on: false }); return; }
  if (nearFurn) return buyFurniture(nearFurn);
  if (nearCar) { net?.send({ t: 'race', k: 'join', car: nearCar }); return; }
  if (nearSwim === 'stroke') { stroke.tap(); return; }
  if (nearSwim) { net?.send({ t: 'swim', k: nearSwim }); if (nearSwim === 'join' && !me.chick.wear) toast('要先換上泳衣才能下水比賽喔 🩱'); return; }
  if (nearHouse && !nearPortal) {
    const o = nearHouse.owner;
    if (o?.kind === 'me') { visitWant = { k: '', n: profile.name, plot: nearHouse.plot }; net?.send({ t: 'homeIn' }); return; }
    if (o?.k) { drums.hit('rim', 0.4); setTimeout(() => drums.hit('rim', 0.35), 220); setTimeout(() => drums.hit('rim', 0.3), 440); visitWant = { k: o.k, n: o.name, plot: nearHouse.plot }; net?.send({ t: 'knock', k: o.k }); }
    else if (o) toast(`${o.name}還沒有入住喔`);
    else toast('登入之後就會有自己的家，就在這一間喔 🏠 重新整理回到開始畫面，用 Google 或 LINE 登入就能入住', 5000);
    return;
  }
  if (onMat()) return me.item ? useItem() : openShop('picnic');
  if (seatedWithFood()) return useItem();
  if (me.activity === 'fish') return fishing.press(sky.night > 0.5);
  if (atFishPool()) return releaseGoldfish();
  if (atHoop()) return shoot();
  if (atPodium()) return openBoard('conf');
  if (me.activity === 'idle' && nearDive) return dive(nearDive);
  if (me.activity !== 'idle') return standUp();
  // beach volleyball: hit the ball, or join the team on the half you're standing on
  const mc = myCourt();
  if (mc) {
    const now = sharedNow();
    if (mc.canHit(me.id, me.x, me.z, now)) {
      // tell the server exactly where we are first, so a last-second dash still counts
      net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry });
      net?.send({ t: 'vb', k: 'hit', c: mc.def.id });
      const tr = mc.active(now);
      me.chick.playEmote(mc.def.needs ? 'swing' : volleyMove(tr ? ballAt(mc.def, tr, now).y : 1));
    } else {
      const tr = mc.active(now);
      if (tr && tr.to === mc.sideOf(me.id) && now > tr.t0) toast(Math.hypot(me.x - tr.x1, me.z - tr.z1) > 2.5 ? '再靠近圈圈一點！' : '球還在天上，等它快掉下來再打！', 1600);
    }
    return;
  }
  if (vbJoin !== null && !nearSpot) {
    const d = COURTS[vbJoin.court];
    if (d.needs && me.item !== d.needs) return toast(d.needs === 'racket' ? '要先借羽毛球拍：1F 櫃台，或球場旁的狐狸教練 🦊' : '要先借桌球拍：1F 櫃台，或房間裡的貓熊教練 🐼', 3500);
    net?.send({ t: 'vb', k: 'join', c: vbJoin.court, side: vbJoin.side });
    toast(d.teamMax === 1 ? `開始打${d.label}！球過來時跑到圈圈裡按「擊球」` : `加入${TEAM_NAMES[vbJoin.side]}！球落下前跑到圈圈裡按「擊球」`, 4000);
    return;
  }
  if (nearClover != null && clovers) {
    const got = clovers.pick(nearClover, fx);
    if (got) {
      me.chick.playEmote('bow'); net?.send({ t: 'emote', e: 'bow' }); ev('clover');
      // a little find: a glint, a green ring in the grass, the count popping up; all of today's, a fanfare
      { const at = new THREE.Vector3(me.x, 0.15, me.z), all = got.today >= got.of; juice.ring(at, '#7ed36a', all ? 3 : 1.6); juice.spark(at.clone().setY(0.5), all ? 1.6 : 1, '#e8ffd0'); fx.spawn(`🍀 ${got.today}/${got.of}`, '#3fae5a', at.clone().setY(2.4), new THREE.Vector3(0, 1, 0), 1.6, 1); drums.chime(); if (all) { juice.slowmo(0.5, 600); for (let k = 0; k < 8; k++) fx.spawn(['🍀', '✨'][k % 2], '#7ed36a', at.clone().setY(2), new THREE.Vector3(Math.cos(k) * 1.4, 1.5, Math.sin(k) * 1.4), 1.5, 0.8); } }
      toast(got.today >= got.of ? `🍀 今天的 ${got.of} 片幸運草全部找到了！總共收集 ${got.total} 片，明天會長出新的喔` : `🍀 找到幸運草了！今天找到 ${got.today}／${got.of} 片，總共收集 ${got.total} 片`, 3500);
      updateActionButton();
    }
    return;
  }
  if (nearBoard) return openBoard(nearBoardId);
  if (nearPortal) {
    if (unpaid && me.item === unpaid && shopRoomAt(me.x, me.z) === 'store') return toast('還沒結帳喔！先拿到櫃台結帳 🛒', 2500);
    if (nearPortal.shop === 'exchange') setTimeout(() => void exchange.checkIn(), 1200); // the day's first visit: a gift
    // the exchange's newspapers stay in the exchange: leaving with one, you put it back on the rack
    if (me.item === 'paper' && roomAt(me.x, me.z)?.id === 'broker') { me.item = null; me.chick.setItem(null); net?.send({ t: 'item', item: null }); toast('報紙是交易所的，放回報架囉 📰', 2200); }
    if (nearPortal.to === RACE_ARRIVE || nearPortal.to === FERRY_HOME) return shuttleTrip(nearPortal.to, nearPortal.msg, nearPortal.to === RACE_ARRIVE);
    return goTo(nearPortal.to, nearPortal.msg);
  }
  if (nearDoor === 'lift') return openSheet('liftPanel');
  if (nearDoor === 'gym' && !nearPortal) return goTo(GYM_LOBBY_DOOR.inside, '歡迎來到小雞運動中心！櫃台可以借球拍 🏸 搭電梯上樓打球');
  if (nearDoor) {
    const into = nearDoor === 'in';
    goTo(into ? { x: HALL_DOOR.x, z: HALL_DOOR.z - 0.5, ry: Math.PI } : { x: CASTLE_DOOR.x, z: CASTLE_DOOR.z + 1.2, ry: 0 }, into ? '歡迎來到蛋殼城堡大廳 👑' : '回到遊樂園囉！');
    return;
  }
  if (nearShrine === 'pray') {
    ev('pray');
    me.chick.playEmote('bow'); net?.send({ t: 'emote', e: 'bow' }); drums.bell();
    const p = me.chick.root.position;
    setTimeout(() => { for (let i = 0; i < 6; i++) fx.spawn(i % 2 ? '✨' : '🌸', '#ff8fb1', new THREE.Vector3(p.x, 2.5, p.z), new THREE.Vector3(Math.cos(i) * 0.8, 1.1, Math.sin(i) * 0.8), 1.8, 0.8); }, 600);
    toast(BLESSINGS[Math.floor(Math.random() * BLESSINGS.length)]);
    return;
  }
  if (nearJobs) { net?.send({ t: 'job', k: 'list' }); return; }
  if (nearUse) return useHome(nearUse);
  if (nearShrine === 'omikuji') {
    ev('fortune');
    const f = todaysFortune(guest);
    $('fLevel').textContent = f.level; $('fMsg').textContent = f.message; $('fItem').textContent = f.item;
    $('fPlace').textContent = f.place; $('fColor').textContent = f.color; $('fSwatch').style.background = f.colorHex;
    drums.bell();
    return openSheet('fortunePanel');
  }
  if (!nearSpot && nearNpc) return npcs.talk(nearNpc, t, fx);
  if (nearSpot) {
    if (nearSpot.kind === 'shop' && nearSpot.id.startsWith('broker')) { openSheet('stockPanel'); void exchange.show(); return; }
    if (nearSpot.id === 'paperrack' && me.item === 'paper') { // fold it and clip it back on its bar
      me.item = null; me.chick.setItem(null); net?.send({ t: 'item', item: null }); paperReader.close();
      return toast('把報紙摺好，放回報架了 📰', 2000);
    }
    if (nearSpot.kind === 'shop') return openShop(nearSpot.id);
    if (occupied(nearSpot)) return toast('有小雞在用了，等一下喔');
    if (nearSpot.pool === 'tram' && !tramHere(nearSpot)) return toast('電車還沒到站，等一下喔 🚃');
    const s = nearSpot;
    me.activity = s.kind as Activity; me.spot = s.seats ? null : s.id; me.x = s.x; me.z = s.z; me.ry = s.ry;
    me.chick.activity = me.activity;
    const boat = swanSpot(s.id);
    if (boat) {
      const v = swans.pose(boat.k);
      if (boat.passenger) { me.x = v.x; me.z = v.z; me.ry = v.ry; } // you're carried with the boat: your place is the boat's
      else { me.x = v.x; me.z = v.z; me.ry = v.ry; swans.board(); toast('推搖桿往想去的方向，就會踩踏板划過去 🦢 划回碼頭旁邊再下船', 4200); }
      me.chick.blend = 0.9;
    }
    camTurn = boat ? { ry: s.ry + Math.PI + 0.35, t: 1.6, dist: 9, h: 2.4 } : s.id.startsWith('cine')
      ? { ry: s.ry + Math.PI, t: 1.6, dist: 6.5, h: 0.9 } // sit behind your chick, facing the screen
      : s.id.startsWith('boulder') ? { ry: s.ry + Math.PI + 0.45, t: 1.6, dist: 7, h: 2.2 } // a climber faces the wall: watch from the mats behind, a little to the side
      : { ry: s.ry + 0.35, t: 1.2, dist: s.id === 'wheel' ? 17 : s.kind === 'ride' ? 12 : undefined };
    if (isAuto(s.id)) {
      carV = 0; steerS = 0; radio.tune(radioPick); music.duck(radioPick >= 0);
      toast(isTouch ? '搖桿往上踩油門、往下煞車／倒車，左右轉彎 🚗 📻 可以換電台' : '↑↓ 油門／煞車倒車，←→ 轉彎，Shift 加速，H 按喇叭，R 換電台 🚗', 4200);
    }
    if (s.id.startsWith('cine')) { const ns = nowShowing(sharedNow()); toast(`🎬 正在播放《${ns.film.title}》，下一部《${ns.next.title}》`, 3500); }
    net?.send({ t: 'act', a: s.kind, spot: s.id });
    if (s.id === 'ringmt' && !ringOpponent()) openFighterPicker();
    return;
  }
  useItem();
}
function useItem() {
  if (!me) return;
  if (me.item) {
    if (unpaid && me.item === unpaid) return toast('要先到櫃台結帳才能吃喔 🛒', 2200);
    const kind = ITEMS[me.item]?.kind ?? 'food';
    if (kind !== 'keep') tutSipped = true;
    if (me.item === 'book') return openBooks();
    if (me.item === 'paper') { doEmote('wave'); return paperReader.show(exchange.day); }
    if (kind === 'keep') return doEmote(me.item === 'racket' || me.item === 'paddle' ? 'swing' : 'wave');
    doEmote('sip');
    if (++sips >= BITES) {
      setTimeout(() => {
        if (!me) return;
        me.item = null; me.chick.setItem(null); net?.send({ t: 'item', item: null });
        toast(kind === 'drink' ? '喝完了，好滿足！✨' : '吃完了，好好吃！✨');
        drums.chime(); const p = me.chick.root.position; for (let k = 0; k < 3; k++) fx.spawn(['✨', '♥', '✨'][k], ['#ffd447', '#ff4d6d', '#ffd447'][k], new THREE.Vector3(p.x + (k - 1) * 0.4, 2.2, p.z), new THREE.Vector3((k - 1) * 0.3, 1, 0), 1.2, 0.9);
      }, 1400);
    }
  }
}
$('btnAction').onclick = () => { if (strokeTapped) { strokeTapped = false; return; } primaryAction(); };
// (a stroke goes on the press, not the release, so the timing is what you felt)
$('btnAction').addEventListener('pointerdown', () => { if (strokeOn()) { strokeTapped = true; stroke.tap(); } });
addEventListener('keydown', (e) => { if ((e.code === 'Space' || e.key === 'j' || e.key === 'J') && strokeOn() && !e.repeat && document.activeElement?.tagName !== 'INPUT') { e.preventDefault(); stroke.tap(); } });
input.onAction = primaryAction;
// space: an ollie on a skateboard; on foot, a hop (sitting, riding or busy, it does what E does)
input.onSpace = () => {
  if (onSkateboard()) { ollie(); return true; }
  if (!me || me.activity !== 'idle' || me.spot) return false;
  hop(); return true;
};
let lastHop = 0;
/** a little jump on the spot or on the move; everyone nearby sees it */
function hop() {
  if (!me || performance.now() - lastHop < 650) return;
  lastHop = performance.now();
  doEmote('jump');
}
/** riding a skateboard */
const onSkateboard = () => !!me && me.activity === 'drive' && !!me.spot?.startsWith('skate');
let lastOllie = 0;
/** jump: the board pops up with you */
function ollie() {
  if (!me || performance.now() - lastOllie < 800) return;
  lastOllie = performance.now();
  me.chick.playEmote('ollie'); net?.send({ t: 'emote', e: 'ollie' });
  drums.hit('rim', 0.5); setTimeout(() => drums.hit('kick', 0.35), 620); // the tail's pop, then the landing
}

/** the shop door you're standing at, if any: from the street in, or from inside back out */
function shopPortal(x: number, z: number) {
  for (const t of TOWN_SHOPS) {
    const room = SHOP_ROOMS.find((r) => r.id === t.id)!, d = shopDoor(t), e = shopExit(room);
    if (Math.hypot(d.x - x, d.z - z) < 1.9) return { shop: t.id, to: shopEntry(room), msg: `歡迎光臨${SHOPS[t.id].name}！` };
    if (Math.hypot(e.x - x, e.z - z) < 2.2) return { shop: t.id, to: shopStreet(t), msg: '回到老街囉！' };
  }
  return null;
}

/** Borrowed rackets and paddles go back when you leave the court (or the sports centre, however you leave). */
let lastCourt: string | null = null;
function returnGear() {
  if (!me) return;
  const court = myCourt()?.def ?? null;
  const left = lastCourt !== null && court === null;
  const held = me.item === 'racket' || me.item === 'paddle';
  const outside = !roomAt(me.x, me.z)?.id.startsWith('gym');
  if (held && (left || outside)) {
    const what = me.item === 'racket' ? '羽毛球拍' : '桌球拍';
    me.item = null; me.chick.setItem(null); net?.send({ t: 'item', item: null });
    toast(left ? `離開球場，${what}還給教練了 👋` : `${what}還給櫃台了，謝謝光臨！`);
  }
  lastCourt = court?.id ?? null;
}

/** fade to black and step somewhere else (through a door, or out of the lift) */
// 小雞渡輪 to 小雞賽車場, out on its own island in the south. Instead of a cut, you board and the
// ferry casts off: the camera rides behind it as it swings out and crosses the sea with the other
// island ahead, then a fade and you step off at the far jetty (a tap skips it).
let circuitWarm = false;
let trip: { msg: string; t0: number; dur: number; eye0: THREE.Vector3; tgt0: THREE.Vector3; eye1: THREE.Vector3; tgt1: THREE.Vector3; faded?: boolean; boat: THREE.Object3D; other: THREE.Object3D | null; home: { p: THREE.Vector3; ry: number }; path: THREE.CubicBezierCurve3 } | null = null;
function shuttleTrip(to: { x: number; z: number; ry: number; cam?: number }, msg: string, go: boolean) {
  if (!me) return;
  ensureAt(RACE_ARRIVE.x, RACE_ARRIVE.z); // (the circuit, and its jetty and boat, built if they weren't)
  // (the park's boat makes the crossing either way, so it's never hidden with the far island)
  const boat = circuit.ferries.main, other = circuit.ferries.far, depart = go ? boat : other, arrive = go ? other : boat;
  const ryOf = (o: THREE.Object3D) => { const q = new THREE.Quaternion(); o.getWorldQuaternion(q); return new THREE.Euler().setFromQuaternion(q, 'YXZ').y; };
  const bw = depart ? depart.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(me.x, 0, me.z), ow = arrive ? arrive.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(to.x, 0, to.z);
  const h0 = depart ? ryOf(depart) : 0, h3 = arrive ? ryOf(arrive) : 0;
  const f0 = new THREE.Vector3(Math.sin(h0), 0, Math.cos(h0)), f3 = new THREE.Vector3(Math.sin(h3), 0, Math.cos(h3));
  // out ahead from the berth, round, and in towards the other jetty's berth from seaward
  const path = new THREE.CubicBezierCurve3(bw.clone().setY(0), bw.clone().addScaledVector(f0, 70).setY(0), ow.clone().addScaledVector(f3, 70).setY(0), ow.clone().addScaledVector(f3, 6).setY(0));
  const eye0 = camera.position.clone(), tgt0 = controls.target.clone();
  goTo(to, msg);
  $('flash').hidden = true; $('toast').hidden = true; // (the welcome waits till you're there)
  trip = { msg, t0: performance.now(), dur: 9000, eye0, tgt0, eye1: camera.position.clone(), tgt1: controls.target.clone(), boat, other, home: { p: boat.position.clone(), ry: boat.rotation.y }, path };
  if (other) other.visible = false; // (it's the one coming in)
  camera.position.copy(eye0); controls.target.copy(tgt0);
  const cap = $('tripCap');
  cap.innerHTML = go ? '<b>⛴ 小雞渡輪出航！</b><span>小雞賽車場在南邊海上的小島 🏝️</span>' : '<b>⛴ 搭渡輪回小雞遊樂園</b><span>往北回到主島的海灘</span>';
  cap.hidden = false; document.body.classList.add('trip');
  controls.maxDistance = 1e4; // (the usual camera stays within 22 m of you: not out here)
  drums.chime();
}
function endTrip() {
  if (!trip) return;
  camera.position.copy(trip.eye1); controls.target.copy(trip.tgt1);
  // the boats back at their berths (the one you came on is "there" now, the other one here)
  trip.boat.position.copy(trip.home.p); trip.boat.rotation.set(0, trip.home.ry, 0);
  if (trip.other) trip.other.visible = true;
  toast(trip.msg, 3200);
  trip = null; $('tripCap').hidden = true; document.body.classList.remove('trip');
  controls.maxDistance = 22;
}
addEventListener('pointerdown', () => { if (trip && performance.now() - trip.t0 > 600) endTrip(); });
/** the crossing: the boat along its course with you on the stern deck, the camera behind it */
function tripCamera() {
  if (!trip || !me) return false;
  const k = (performance.now() - trip.t0) / trip.dur;
  if (k >= 0.88 && !trip.faded) { trip.faded = true; const fl = $('flash'); fl.classList.add('dark'); fl.hidden = false; fl.style.animation = 'none'; void fl.offsetWidth; fl.style.animation = ''; setTimeout(() => { fl.hidden = true; fl.classList.remove('dark'); }, 800); }
  if (k >= 0.94) { endTrip(); return false; }
  // pulling away slowly, up to speed, easing off at the end
  const e = k < 0.15 ? 0.5 * (k / 0.15) ** 2 * 0.15 : k > 0.9 ? 1 : 0.075 + ((k - 0.15) / 0.75) * 0.925;
  const u = Math.min(1, Math.max(0, e)), pos = trip.path.getPoint(u), tan = trip.path.getTangent(Math.min(0.999, Math.max(0.001, u)));
  const ry = Math.atan2(tan.x, tan.z), bob = Math.sin(performance.now() / 600) * 0.06;
  const b = trip.boat; b.position.set(pos.x - (b.parent?.position.x ?? 0), SEA_Y - 0.05 + bob, pos.z - (b.parent?.position.z ?? 0)); b.rotation.set(Math.sin(performance.now() / 900) * 0.02, ry, Math.sin(performance.now() / 700) * 0.025);
  // you, on the stern deck looking ahead
  const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)), side = new THREE.Vector3(fwd.z, 0, -fwd.x);
  const deck = pos.clone().addScaledVector(fwd, -2.6); deck.y = SEA_Y + 0.85 + bob;
  me.chick.root.position.copy(deck); me.chick.root.rotation.y = ry;
  // the camera: from where it was, round behind the boat, riding along above and to one side
  const chase = pos.clone().addScaledVector(fwd, -17).addScaledVector(side, 7).setY(8.5);
  const look = pos.clone().addScaledVector(fwd, 26).setY(1.5);
  const w = Math.min(1, k / 0.14), ww = w * w * (3 - 2 * w);
  camera.position.copy(trip.eye0.clone().lerp(chase, ww)); controls.target.copy(trip.tgt0.clone().lerp(look, ww));
  return true;
}
function goTo(to: { x: number; z: number; ry: number; cam?: number }, msg: string) {
  if (!me) return;
  // a room nobody has been in yet is built now, behind the fade: let the dark show first, then build
  if (needsBuild(to.x, to.z)) {
    const fl = $('flash'); fl.classList.add('dark'); fl.hidden = false; fl.style.animation = 'none';
    requestAnimationFrame(() => requestAnimationFrame(() => { ensureAt(to.x, to.z); goTo(to, msg); }));
    return;
  }
  if (myCourt()) net?.send({ t: 'vb', k: 'leave' });
  const fl = $('flash'); fl.classList.add('dark'); fl.hidden = false; fl.style.animation = 'none'; void fl.offsetWidth; fl.style.animation = '';
  setTimeout(() => { fl.hidden = true; fl.classList.remove('dark'); }, 800);
  // stepping out of a building: walk a few steps clear of the door and look outward, with the
  // camera just outside the door (never back inside the building behind you)
  const leaving = !!roomAt(me.x, me.z) && !roomAt(to.x, to.z);
  if (leaving) to = { ...to, x: to.x + Math.sin(to.ry) * 4, z: to.z + Math.cos(to.ry) * 4 };
  me.x = to.x; me.z = to.z; me.ry = to.ry;
  me.chick.root.position.set(to.x, 0, to.z);
  controls.target.set(to.x, 1.2, to.z);
  // indoors the camera sits closer, so it stays inside the room
  const back = leaving ? 5.6 : roomAt(to.x, to.z) ? 6.5 : 7, up = leaving ? 3.2 : roomAt(to.x, to.z) ? 6 : 4.2;
  const ca = to.ry + (leaving ? to.cam ?? 0.65 : 0); // a little to one side, past whatever stands by the door
  camera.position.set(to.x - Math.sin(ca) * back, up, to.z - Math.cos(ca) * back);
  // (stepping into your home the door's right behind you: look in from the corner beside it instead,
  // up under the ceiling, rather than straight down on your own head)
  if (!leaving && roomAt(to.x, to.z)?.id === 'home') camera.position.set(to.x + 3.6, HOME_H - 0.35, to.z + 0.7);
  lastTarget.set(to.x, 1.2, to.z);
  net?.send({ t: 'move', x: to.x, z: to.z, ry: to.ry });
  toast(msg);
}
// fast travel from the big map: land just outside the place, facing it
minimap.onTravel = (zn) => {
  if (!me) return;
  if (errands.job) { toast('跑腿中不能用地圖直接過去喔，走路、騎車或開車送過去吧 🚗', 2600); return; }
  openSheet(null);
  if (me.activity !== 'idle') standUp();
  const fixed: Record<string, { x: number; z: number; ry: number }> = {
    plaza: { x: 0, z: 7, ry: Math.PI }, gate: { x: 0, z: 31, ry: Math.PI }, castle: { x: CASTLE_DOOR.x, z: CASTLE_DOOR.z + 2.5, ry: Math.PI },
    town: { x: -42, z: 0, ry: -Math.PI / 2 }, nightmarket: { x: 43, z: 0, ry: Math.PI / 2 },
    gym: { x: GYM_DOOR.x + Math.sin(GYM_RY) * 1.5, z: GYM_DOOR.z + Math.cos(GYM_RY) * 1.5, ry: GYM_RY + Math.PI },
    exchange: { x: EXCH_DOOR.x - 2.5, z: EXCH_DOOR.z, ry: Math.PI / 2 }, // on the path, facing the doors
    // in front of the beer garden's sign on the path in, facing it (the garden behind it); on the path
    // up to the pavilion, facing its way in
    beer: { ...beerAt(-7.0, -6.0), ry: BEER.ry + Math.PI / 4 },
    gossip: { ...gossipAt(0, -8.6), ry: GOSSIP.ry },
    // at the head of the jetty, the boarding button right there, facing the boat; and in front of the
    // swim race's entry tent
    ferry: { x: FERRY_HOME.x, z: FERRY_HOME.z, ry: FERRY_HOME.ry + Math.PI },
    // on the circuit's island: at its jetty head facing the boat, and in front of the garages
    cferry: { x: circuit.stop.x, z: circuit.stop.z - 1.4, ry: 0 },
    // 小雞村: over the bridge at the start of the lane, facing up it; the green at its end; and back
    // at the park end of the bridge, facing the park
    village: { x: VILLAGE.lane.x0 - 2, z: 0, ry: -Math.PI / 2 }, vlane: { x: VILLAGE.lane.x0 - 2, z: 0, ry: -Math.PI / 2 },
    vgreen: { x: VILLAGE.green.x + VILLAGE.green.r + 1.5, z: 0, ry: -Math.PI / 2 },
    vback: { x: VILLAGE.bx0 + 3, z: 0, ry: Math.PI / 2 },
    pits: { x: CIRCUIT.x - 54, z: CIRCUIT.z + 55, ry: 0 },
    stand: { x: CIRCUIT.x + 20, z: CIRCUIT.z + 52, ry: 0 },
    swimrace: { x: SWIM_TENT.x - Math.sin(SWIM_RACE.a) * 2.2, z: SWIM_TENT.z - Math.cos(SWIM_RACE.a) * 2.2, ry: SWIM_RACE.a },
  };
  let to = fixed[zn.id];
  // a house in 小雞村: on its front step, facing the door
  const hm = /^home(\d)$/.exec(zn.id);
  if (hm) { const h = HOME_PLOTS[+hm[1]]; to = { x: h.step.x, z: h.side * 5.6, ry: h.side > 0 ? 0 : Math.PI }; }
  if (!to) {
    // otherwise: just outside the edge of the place, on the side facing the middle of the island
    const l = Math.hypot(zn.x, zn.z) || 1, d = zn.r + 1.2;
    const x = zn.x - (zn.x / l) * d, z = zn.z - (zn.z / l) * d;
    to = { x, z, ry: Math.atan2(zn.x - x, zn.z - z) };
  }
  ev('map');
  goTo(to, `✨ 咻～到${zn.name}了！`);
};

// the lift: one button per floor, and the way out
GYM_FLOORS.forEach((f, i) => button($('liftGrid'), f.name, () => {
  openSheet(null);
  if (roomAt(me?.x ?? 0, me?.z ?? 0)?.id === f.id) return toast(`你已經在 ${f.name} 了`);
  drums.chime();
  goTo({ ...liftArrive(f), ry: Math.PI }, ['1F 櫃台大廳到了，可以借球拍喔', '2F 羽毛球館到了 🏸', '3F 桌球室到了 🏓', '4F 籃球場到了 🏀 站上黃色圈圈就能投籃', '5F 游泳池到了 🏊 先到泳衣店換泳衣再下水', '6F 抱石館到了 🧗 站到牆下就能開始爬'][i]);
}));
button($('liftGrid'), '離開運動中心', () => {
  openSheet(null);
  goTo({ x: GYM_DOOR.x + Math.sin(GYM_RY) * 1.2, z: GYM_DOOR.z + Math.cos(GYM_RY) * 1.2, ry: GYM_RY }, '回到遊樂園囉！');
});

// 3F basketball: stand on a spot and shoot; others see your shots too
const flying: { ball: THREE.Object3D; from: THREE.Vector3; hoop: { x: number; z: number }; t: number; made: boolean; mine: boolean; swish: boolean; pts: number; landed?: boolean }[] = [];
let streak = 0, lastShot = 0;
let hoopBest = store.get<number>('chick.hoopBest', 0);
const atHoop = () => !!me && me.activity === 'play' && !!me.spot?.startsWith('hoop');
const atPodium = () => !!me && me.activity === 'play' && me.spot === 'podium';
function throwBall(c: Chick, hoopId: string, made: boolean, mine = false, swish = false, pts = 0) {
  const h = HOOPS.find((x) => x.id === hoopId)?.rim;
  if (!h) return;
  const b = basketball(); scene.add(b);
  const p = c.root.position;
  flying.push({ ball: b, from: new THREE.Vector3(p.x, 2.2, p.z), hoop: h, t: 0, made, mine, swish, pts });
  c.playEmote('shoot');
}
// 投籃挑戰: a round against the clock (hoopgame.ts); everyone sees your shots go in or not
const mg = new Minigame();
mg.onTick = (n) => drums.hit(n > 0 ? 'rim' : 'kick', 0.6);
const hoop = new HoopGame(mg);
hoop.onShot = (made, swish, pts) => {
  if (!me || !me.spot) return;
  throwBall(me.chick, me.spot, made, true, swish, pts);
  net?.send({ t: 'emote', e: made ? 'swish' : 'shoot' });
  setTimeout(() => { if (made) { drums.hit('snare', 0.4); if (swish) drums.chime(); } }, 900);
};
hoop.onEnd = (score, rank) => net?.send({ t: 'mgr', game: 'hoop', score, rank });
hoop.again = () => startHoop();
hoop.leave = () => standUp();
function shoot() {
  if (!me || !me.spot || hoop.active || mg.open) return;
  drums.unlock();
  mg.pick('hoop', '投籃挑戰 🏀', '按住「投籃」（或空白鍵），力道條會上下跑，在<b>綠色區</b>放開；左右擺動的瞄準也要在中間。進球 2 分、空心 3 分，連進有加分，最後 10 秒分數加倍！', (d) => startHoop(d), () => standUp());
}
let hoopDiff: 'easy' | 'normal' | 'hard' = 'normal';
function startHoop(d?: 'easy' | 'normal' | 'hard') {
  if (!me || !me.spot) return;
  if (d) hoopDiff = d;
  const rim = HOOPS.find((x) => x.id === me!.spot)?.rim, dist = rim ? Math.hypot(rim.x - me.x, rim.z - me.z) : 5;
  // stand the camera behind the shooter, a little to one side, so the hoop is in view the whole round
  if (rim) camTurn = { ry: Math.atan2(me.x - rim.x, me.z - rim.z) + 0.32, t: 2.4, dist: 7.5, h: 3.2 };
  mg.countdown(() => { if (atHoop()) hoop.start(hoopDiff, dist); });
}
function updateFlying(dt: number) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    f.t += dt;
    const rim = new THREE.Vector3(f.hoop.x, 3.1, f.hoop.z);
    // a miss clips the front of the rim (the side facing the shooter) and comes back out toward them
    const back = new THREE.Vector3(f.from.x - rim.x, 0, f.from.z - rim.z).normalize();
    if (f.t < 0.9) {
      const u = f.t / 0.9, target = f.made ? rim : rim.clone().addScaledVector(back, 0.36).add(new THREE.Vector3(0, 0.1, 0));
      f.ball.position.lerpVectors(f.from, target, u); f.ball.position.y += Math.sin(u * Math.PI) * 2.2;
      f.ball.rotation.x -= dt * 8;
    } else {
      // through the net, or off the rim
      const k = f.t - 0.9;
      if (!f.landed) {
        // the moment it gets there: through the net with a burst of light and points, or a clang off the rim
        f.landed = true;
        if (f.made) {
          juice.spark(rim, f.swish ? 1.8 : 1.3, f.swish ? '#fff2a0' : '#ffffff'); juice.ring(rim.clone().add(new THREE.Vector3(0, 0.02, 0)), '#ffd447', 1.4);
          fx.spawn(f.pts ? `${f.swish ? '空心！' : ''}+${f.pts}` : f.swish ? '空心！' : '進了！', f.swish ? '#ff8a3c' : '#ffd447', rim.clone().add(new THREE.Vector3(0, 0.6, 0)), new THREE.Vector3(0, 1.2, 0), 1.3, f.swish ? 1.1 : 0.9);
          if (f.mine) { juice.hitStop(f.swish ? 90 : 50); juice.shake(f.swish ? 0.25 : 0.12); }
        } else {
          juice.spark(rim.clone().addScaledVector(back, 0.36), 0.6, '#d7dde6');
          fx.spawn('鏘！', '#9aa3ad', rim.clone().add(new THREE.Vector3(0, 0.5, 0)), new THREE.Vector3(0, 0.8, 0), 0.9, 0.6);
        }
      }
      const out = f.made ? 0 : 0.36 + k * 1.9, side = f.made ? 0 : k * 0.5; // off the rim: back toward the shooter, a little to one side
      f.ball.position.set(rim.x + back.x * out - back.z * side, Math.max(0.24, 3.1 + (f.made ? -k * 3 : k * 1.2) - 4.9 * k * k), rim.z + back.z * out + back.x * side);
      if (k > 0.05 && k < 0.08 && f.made) fx.spawn('✨', '#ffd447', rim.clone(), new THREE.Vector3(0, 0.6, 0), 0.8, 0.8);
    }
    if (f.t > 2) { f.ball.removeFromParent(); flying.splice(i, 1); }
  }
}

function updateActionButton() {
  if (!me) return;
  const btn = $<HTMLButtonElement>('btnAction');
  let label = '';
  nearSpot = null;
  nearNpc = null;
  nearBoard = false;
  nearShrine = null; nearJobs = false; nearUse = null;
  nearDoor = null;
  nearPortal = null;
  nearDive = null;
  nearHouse = null;
  nearFurn = null;
  nearCar = null;
  nearSwim = null;
  // load a whiteboard's drawing once you're close enough to see it (asking again if the answer got lost)
  let dBoard = Infinity;
  for (const b of BOARDS) {
    const d = Math.hypot(b.x - me.x, b.z - me.z);
    if (d < dBoard) { dBoard = d; nearBoardId = b.id; }
    if (d < 25 && net && !boardLoaded.has(b.id) && Date.now() - (boardAsked.get(b.id) ?? 0) > 4000) { boardAsked.set(b.id, Date.now()); net.send({ t: 'board', b: b.id }); }
  }
  if (onMat()) label = me.item ? useLabel(me.item) : '打開野餐籃';
  else if (seatedWithFood()) label = useLabel(me.item);
  else if (me.activity === 'fish') label = fishing.label();
  else if (atFishPool()) label = '放生金魚 🐟';
  else if (atHoop()) label = hoop.active || mg.open ? '' : '投籃挑戰 🏀';
  else if (atPodium()) label = '畫投影片';
  else if (me.activity !== 'idle') label = swanSpot(me.spot) ? (swans.fromJetty(swanSpot(me.spot)!.k) > 2.3 ? '划回碼頭下船' : '下船') : me.activity === 'drive' ? (me.spot?.startsWith('skate') ? '下滑板' : '下車') : me.activity === 'ride' ? '下來' : '起來';
  else if (dBoard < 2.8 && !SPOTS.some((sp) => sp.kind === 'sit' && Math.hypot(sp.x - me!.x, sp.z - me!.z) < dBoard)) { nearBoard = true; label = '畫白板'; } // a closer seat wins
  else if (Math.hypot(CASTLE_DOOR.x - me.x, CASTLE_DOOR.z - me.z) < 3) { nearDoor = 'in'; label = '進入城堡'; }
  else if (Math.hypot(HALL_DOOR.x - me.x, HALL_DOOR.z - me.z) < 2.6) { nearDoor = 'out'; label = '離開城堡'; }
  else if (Math.hypot(GYM_DOOR.x - me.x, GYM_DOOR.z - me.z) < 2.8) { nearDoor = 'gym'; label = '進入運動中心'; }
  else if (Math.hypot(GYM_LOBBY_DOOR.exit.x - me.x, GYM_LOBBY_DOOR.exit.z - me.z) < 2.0) { nearPortal = { shop: '', to: { x: GYM_DOOR.x + Math.sin(GYM_RY) * 1.2, z: GYM_DOOR.z + Math.cos(GYM_RY) * 1.2, ry: GYM_RY }, msg: '回到遊樂園囉！' }; nearDoor = 'gym'; label = '離開運動中心'; }
  else if (Math.hypot(MUAY_DOOR.x - me.x, MUAY_DOOR.z - me.z) < 2.6) { nearPortal = { shop: '', to: muayEntry, msg: '歡迎來到啾啾泰拳館 🥊 走進紅色角就能挑戰對手！' }; nearDoor = 'gym'; label = '進入泰拳館'; }
  else if (Math.hypot(muayExit.x - me.x, muayExit.z - me.z) < 2.2) { nearPortal = { shop: '', to: { x: MUAY_DOOR.x + Math.sin(MUAY_RY) * 1.4, z: MUAY_DOOR.z + Math.cos(MUAY_RY) * 1.4, ry: MUAY_RY }, msg: '回到遊樂園囉！' }; nearDoor = 'gym'; label = '離開泰拳館'; }
  else if (Math.hypot(EXCH_DOOR.x - me.x, EXCH_DOOR.z - me.z) < 2.6) { nearPortal = { shop: 'exchange', to: shopEntry(brokerRoom()), msg: '歡迎來到小雞證券交易所 📈 到交易電腦或櫃台就能看盤交易' }; nearDoor = 'gym'; label = '進入交易所'; }
  else if (Math.hypot(shopExit(brokerRoom()).x - me.x, shopExit(brokerRoom()).z - me.z) < 2.2) { nearPortal = { shop: '', to: { x: EXCH_DOOR.x - 0.9, z: EXCH_DOOR.z, ry: -Math.PI / 2 }, msg: '回到遊樂園囉！' }; nearDoor = 'gym'; label = '離開交易所'; } // (out at the foot of the steps)
  else if (Math.hypot(LIB_DOOR.x - me.x, LIB_DOOR.z - me.z) < 2.6) { nearPortal = { shop: '', to: libEntry, msg: '歡迎來到啾啾圖書館 📚 跟松鼠館長借繪本，坐下來慢慢看' }; nearDoor = 'gym'; label = '進入圖書館'; }
  else if (Math.hypot(libExit.x - me.x, libExit.z - me.z) < 2.2) { nearPortal = { shop: '', to: { x: LIB_DOOR.x + Math.sin(LIB_RY) * 1.4, z: LIB_DOOR.z + Math.cos(LIB_RY) * 1.4, ry: LIB_RY }, msg: '回到遊樂園囉！' }; nearDoor = 'gym'; label = '離開圖書館'; }
  else if (me.activity === 'idle' && library.nearShelf(me.x, me.z)) { nearDive = 'books'; label = '找繪本看'; }
  else if (Math.hypot(CONF_DOOR.x - me.x, CONF_DOOR.z - me.z) < 2.8) { nearPortal = { shop: '', to: confEntry, msg: '歡迎來到小雞開發者大會！上台可以分享，坐下來聽演講 💻' }; nearDoor = 'gym'; label = '進入大會'; }
  else if (Math.hypot(confExit.x - me.x, confExit.z - me.z) < 2.2) { nearPortal = { shop: '', to: { x: CONF_DOOR.x, z: CONF_DOOR.z + 0.6, ry: 0, cam: -0.65 }, msg: '回到遊樂園囉！' }; nearDoor = 'gym'; label = '離開會場'; }
  else if (me.activity === 'idle' && Math.hypot(RACE_STOP.x - me.x, RACE_STOP.z - me.z) < 2.6) { nearPortal = { shop: '', to: RACE_ARRIVE, msg: '歡迎來到小雞賽車場 🏁 往前走到車庫，選一台車出賽' }; nearDoor = 'gym'; label = '搭渡輪去賽車場 ⛴'; }
  else if (me.activity === 'idle' && Math.hypot(circuit.stop.x - me.x, circuit.stop.z - me.z) < 2.6) { nearPortal = { shop: '', to: FERRY_HOME, msg: '回到遊樂園囉！' }; nearDoor = 'gym'; label = '搭渡輪回遊樂園 ⛴'; }
  else if (strokeOn()) { nearSwim = 'stroke'; label = '划水 🌊'; }
  else if (inSwim()) { nearSwim = 'leave'; label = '退出海泳賽'; }
  else if (me.activity === 'idle' && Math.hypot(SWIM_TENT.x - me.x, SWIM_TENT.z - me.z) < 3.2) { nearSwim = 'join'; label = swimS?.start && raceNowSwim() >= swimS.start ? '海泳賽進行中…' : '報名海泳賽 🏊'; }
  else if (me.activity === 'idle' && (nearCar = circuit.garageAt(me.x, me.z))) label = `開「${RACE_CARS.find((c) => c.id === nearCar)!.name}」出賽 🏎️`;
  else if (me.activity === 'idle' && (nearFurn = showroomPiece())) label = `買「${FURNITURE[nearFurn].name}」👛 ${FURNITURE[nearFurn].price.toLocaleString('en-US')}`;
  else if (roomAt(me.x, me.z)?.id === 'home' && Math.hypot(homeExit.x - me.x, homeExit.z - me.z) < 2.2) { const p = HOME_PLOTS[homeNow?.plot ?? 0]; nearPortal = { shop: '', to: { x: p.step.x, z: p.step.z, ry: p.ry }, msg: homeNow?.mine === false ? `謝謝招待，下次再來玩！` : '出門囉！' }; nearDoor = 'gym'; label = '出門'; }
  else if (!roomAt(me.x, me.z) && (nearHouse = houseDoor())) {
    const o = nearHouse.owner;
    if (o?.kind === 'me') label = '回家 🏠';
    else if (o) label = `敲門（${o.name}家）`;
    else if (nearHouse.first) label = '登入就有自己的家';
    else nearHouse = null;
  }
  else if ((nearPortal = shopPortal(me.x, me.z))) { nearDoor = 'gym'; label = nearPortal.msg.startsWith('回') ? '離開商店' : `進入${SHOPS[nearPortal.shop].name}`; }
  else if (GYM_FLOORS.some((f) => Math.hypot(liftOf(f).x - me!.x, liftOf(f).z - me!.z) < 2.6)) { nearDoor = 'lift'; label = '搭電梯'; }
  else if (Math.hypot(DIVE_POINT.x - me.x, DIVE_POINT.z - me.z) < 1.9) { nearDive = 'dive'; label = '潛水 🤿'; }
  else if (slideT < 0 && Math.hypot(SLIDE.launch.x - me.x, SLIDE.launch.z - me.z) < 0.9) { nearDive = 'slide'; label = '溜滑梯 💦'; } // up on the deck, at the chute's mouth
  else if (slideT < 0 && !wade && Math.hypot(SEA_SLIDE.launch.x - me.x, SEA_SLIDE.launch.z - me.z) < 1.0) { nearDive = 'seaslide'; label = '溜滑梯 💦'; } // up on the deck, at the chute's mouth
  else if (inReef(me.x, me.z) && Math.hypot(REEF_ROPE.x - me.x, REEF_ROPE.z - me.z) < 2.4) { nearDive = 'up'; label = '浮上水面'; }
  else if (inReef(me.x, me.z) && reef.chestNear(me.x, me.z)) { nearDive = reef.chestNear(me.x, me.z)!.id; label = '打開寶箱'; }
  else if (me.activity === 'idle' && roomAt(me.x, me.z)?.id === 'home' && (nearUse = pickHomeUse())) label = homeUseLabel(nearUse);
  else if (me.activity === 'idle' && Math.hypot(JOB_BOARD.x + Math.sin(JOB_BOARD.ry) * 1.2 - me.x, JOB_BOARD.z + Math.cos(JOB_BOARD.ry) * 1.2 - me.z) < 2.2) { nearJobs = true; label = errands.job ? '看看跑腿任務 📋' : '接跑腿任務 📋'; }
  else if (Math.hypot(SHRINE_PRAY.x - me.x, SHRINE_PRAY.z - me.z) < 2.6) { nearShrine = 'pray'; label = '參拜'; }
  else if (Math.hypot(SHRINE_OMIKUJI.x - me.x, SHRINE_OMIKUJI.z - me.z) < 2.6) { nearShrine = 'omikuji'; label = '抽籤'; }
  if (me.activity === 'idle' && !nearBoard && !nearShrine && !nearJobs && !nearUse && !nearDoor && !nearFurn && !nearCar && !nearSwim) {
    let best = nearDive === 'dive' ? 0.8 : SPOT_REACH; // at the end of the pier diving wins, unless you're standing right on a fishing spot
    for (const s of SPOTS) {
      // (a car you walk up to anywhere along its side: how far you are from its body)
      const d = isAuto(s.id) ? (Math.abs(s.x - me.x) > 5 || Math.abs(s.z - me.z) > 5 ? 99 : Math.max(0, Math.hypot(...((a) => [a.x - me!.x, a.z - me!.z] as [number, number])(carAxis(s, me.x, me.z))) - CAR_HALF.w) + 0.5) : Math.hypot(s.x - me.x, s.z - me.z);
      if (d < best && !(s.kind !== 'shop' && occupied(s))) { best = d; nearSpot = s; }
    }
    // seats on the picnic mats nearby
    for (const [owner, { mat }] of mats) {
      if (Math.hypot(mat.x - me.x, mat.z - me.z) > 5) continue;
      matSeats(mat).forEach((st, k) => {
        const s: Spot = { id: `mat:${owner}:${k}`, kind: 'sit', ...st };
        const d = Math.hypot(s.x - me!.x, s.z - me!.z);
        if (d < best && !occupied(s)) { best = d; nearSpot = s; }
      });
    }
    if (nearSpot) label = (nearSpot.id === 'paperrack' && me.item === 'paper' ? '把報紙放回報架' : undefined) ?? RIDE_LABEL[nearSpot.id] ?? BAND_LABEL[nearSpot.id] ?? (nearSpot.id === 'podium' ? '上台演講' : nearSpot.id.startsWith('bike') ? '騎腳踏車' : isAuto(nearSpot.id) ? `開「${STREET_CAR_BY_ID[nearSpot.id].name}」🚗` : nearSpot.id.startsWith('skate') ? '踩上滑板 🛹' : nearSpot.id.startsWith('boulder') ? '開始攀爬 🧗' : nearSpot.id.startsWith('bag') ? '打沙包 🥊' : nearSpot.id === 'ringmt' ? '紅角：挑戰對手 🥊' : nearSpot.id === 'ringmt2' ? '藍角：等玩家挑戰' : nearSpot.id.startsWith('ring') ? '上擂台 🥊' : nearSpot.id.startsWith('hoop') ? '站上投籃點' : nearSpot.id.startsWith('cine') ? '坐下看電影' : nearSpot.id.startsWith('mat:') ? '坐上野餐墊' : undefined) ?? (nearSpot.kind === 'shop' ? SHOPS[nearSpot.id]?.verb ?? (nearSpot.id.startsWith('broker') ? SHOPS.broker.verb : undefined) : undefined) ?? ACTION_LABEL[nearSpot.kind];
    if (nearSpot?.pool === 'tram' && !tramHere(nearSpot)) label = `電車 ${tramWait(nearSpot.id, sharedNow())} 秒後到`;
    else if (!nearSpot && (nearNpc = npcs.nearest(me))) label = `跟${nearNpc.def.name}聊聊`;
    else if (!nearSpot && me.item) label = useLabel(me.item);
    // beach volleyball
    vbJoin = null;
    const mc = myCourt();
    if (mc) {
      nearSpot = null; nearNpc = null;
      label = mc.canHit(me.id, me.x, me.z, sharedNow()) ? '擊球！' : '等球過來';
    } else if (!nearSpot) {
      const def = courtAt(me.x, me.z), c = def && courts.get(def.id);
      const s = def && courtSide(def, me.x, me.z, 1.5);
      if (def && c && s != null && c.state.teams[s].length < def.teamMax) {
        vbJoin = { court: def.id, side: s };
        label = def.teamMax === 1 ? `打${def.label}` : `加入${TEAM_NAMES[s]}`;
        // badminton and table tennis need a racket in your hand
        if (def.needs && me.item !== def.needs) label = `先借${ITEMS[def.needs].label}`;
      }
    }
  } else vbJoin = null;
  nearClover = null;
  // a four-leaf clover right at your feet comes before a chat with someone strolling past (they'll still be there a step away)
  if (me.activity === 'idle' && !nearSpot && !vbJoin && clovers) { const c = clovers.near(me.x, me.z); if (c) { nearClover = c.i; nearNpc = null; label = '摘幸運草 🍀'; } }
  if (atFishPool()) { label = "放生金魚 🐟"; nearSpot = null; }
  if (!label && nearMyPut()) label = `拿起${ITEMS[puts.get(me.id)!.put.item]?.label ?? '東西'}`;
  if (btn.textContent !== label) btn.textContent = label;
  btn.hidden = !label;
  const fishingNow = me.activity === 'fish';
  // (out swimming there's nowhere to lie down or spread a mat)
  const afloat = me.chick.swimming && !fishingNow;
  $('btnLie').hidden = (me.activity !== 'idle' && !fishingNow) || afloat;
  const lieText = fishingNow ? '魚圖鑑' : '躺下';
  if ($('btnLie').textContent !== lieText) $('btnLie').textContent = lieText;
  // the mat button: spread / fold your mat, or stand up while sitting on one
  const mb = $('btnMat'), indoors = roomAt(me.x, me.z) !== null || shopRoomAt(me.x, me.z) !== null;
  const steeringSwan = me.activity === 'drive' && !!swanSpot(me.spot) && !swanSpot(me.spot)!.passenger;
  const ml = onSkateboard() ? '跳 🛹' : steeringSwan ? (swanHome ? '停止自動划' : swans.fromJetty(swanSpot(me.spot)!.k) > 2.3 ? '自動划回碼頭 🦢' : '') : atPodium() ? '下台' : onMat() || atHoop() || seatedWithFood() || me.activity === 'fish' ? '起來' : myCourt() ? '離開球場' : me.activity !== 'idle' || indoors || afloat ? '' : mats.has(me.id) ? '收野餐墊' : '鋪野餐墊';
  if (mb.textContent !== ml) mb.textContent = ml;
  mb.hidden = !ml;
  $('btnPut').hidden = !(me.item && me.activity === 'idle' && !LENT.includes(me.item) && !(unpaid && me.item === unpaid));
  { const inHome = roomAt(me.x, me.z)?.id === 'home'; $('btnDecor').hidden = !(inHome && homeNow?.mine) || !!placing; if (!inHome && placing) endPlace(); placeTick(); }
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let placeT = 0;
/** something picked up in the convenience store that hasn't been paid for yet */
let unpaid: string | null = null;
// ---- paying in 零用錢: the island takes it first, then what was paid for goes ahead ----
const payWait = new Map<string, () => void>();
function payFor(k: string, then: () => void) { payWait.set(k, then); net?.send({ t: 'pay', k }); }
function canAfford(price: number) {
  const life = exchange.life;
  if (!price || life === null || life >= price) return true;
  toast(`👛 零用錢不夠喔（要 ${price}，你有 ${life}）。做每日任務 📋 或跑腿 📦 賺一點吧`, 3800);
  return false;
}
/** remember where you are, to come back there. Only not while in the water (pool, sea, under the
 *  sea, on a slide), where you'd need swimwear you won't have on when you come back: then the last
 *  dry spot is kept. Wearing swimwear on land still counts, or a whole afternoon at the water park
 *  would be forgotten and you'd come back to where you were before it. */
function savePlace() {
  if (!me || swanSpot(me.spot) || inSwanLake(me.x, me.z) || inSea || Math.hypot(me.x, me.z) > WALK_RADIUS + 0.5 && !onDock(me.x, me.z) && !onJetty(me.x, me.z) || inPool(me.x, me.z, 0.5) || roomAt(me.x, me.z)?.id === 'reef' || me.chick.swimming || me.chick.diving || slideT >= 0 || wade) return;
  store.set('chick.place', { x: +me.x.toFixed(2), z: +me.z.toFixed(2), ry: +me.ry.toFixed(2), at: Date.now() });
}
// also the moment you leave, refresh or switch away from the page
addEventListener('pagehide', savePlace);
document.addEventListener('visibilitychange', () => { if (document.hidden) savePlace(); });
/** bumping into other characters: pressing against one, squeezing past, tripping when you run into one */
let bumped = false, pressT = 0, squeezeUntil = 0, tripUntil = 0, lastTrip = 0;
let t = 0, sendT = 0, lastSent = { x: 0, z: 0, ry: 0 };
const lastTarget = new THREE.Vector3();
const WALK = 4.6, RUN = 9;
let skyView = 0; // 0 = normal camera, 1 = looking up at the sky while lying down
let wasLying = false;
const camRay = new THREE.Raycaster();
camRay.layers.enableAll(); // walls merged by the baker are still walls
/** Three tips the first time you play: walking and looking round, playing with things, the map.
 *  Each sits by what it's about; 下一步 moves on, 略過 ends them (they don't come back). */
function showTips() {
  const tips = [
    { at: 'move', title: '走路和看四周', text: isTouch ? '左下的搖桿推哪裡就往哪裡走。一指拖曳畫面可以轉視角，兩指捏可以拉近拉遠。' : '用 WASD 或方向鍵走路，按住 Shift 跑步。拖曳畫面轉視角，滾輪拉近拉遠。' },
    { at: 'act', title: '跟設施玩', text: '走到設施、商店或座位旁邊，右下會跳出大按鈕（像「坐下」「演奏」「搭乘」），按它就能玩。' },
    { at: 'map', title: '看全島、快速移動', text: '點右上的小地圖會放大成全島地圖，點上面的地點就能直接過去。不知道去哪？試試摩天輪、樂團舞台和水上樂園！' },
  ];
  let k = 0;
  store.set('chick.tips', true); // once shown it's been seen: not again, however it's closed (or left open)
  const card = document.createElement('div'); card.className = 'card tips'; card.setAttribute('role', 'dialog'); document.body.append(card);
  const done = () => { card.remove(); store.set('chick.tips', true); tutStart(); };
  const draw = () => {
    const t = tips[k];
    card.dataset.at = t.at;
    card.innerHTML = `<div class="tips-step">${k + 1} / ${tips.length}</div><h3>${t.title}</h3><p>${t.text}</p><div class="tips-btns"><button class="chip skip">略過</button><button class="act main next">${k < tips.length - 1 ? '下一步' : '開始玩！'}</button></div>`;
    (card.querySelector('.skip') as HTMLButtonElement).onclick = done;
    (card.querySelector('.next') as HTMLButtonElement).onclick = () => { if (++k >= tips.length) done(); else draw(); };
  };
  draw();
}

/**
 * Put the camera behind the chick when you arrive, turning round until nothing (a gate,
 * a sign, a building) stands between them; otherwise it can start inside a wall and
 * the screen is one flat colour until you drag the view.
 */
function placeStartCamera(x: number, z: number, prefer: number) {
  const from = new THREE.Vector3(x, 1.2, z), dir = new THREE.Vector3();
  const solidOnly = scene.children.filter((o) => o.visible && o !== me?.chick.root && !(o instanceof THREE.Points) && !(o instanceof THREE.Sprite));
  let best = prefer, bestClear = -1;
  // up and back, looking down at about 37 degrees: you see round you, not just the ground ahead
  // (a phone held upright shows less across, so it stands a little further back)
  const R = isTouch ? 14 : 12.5, UP = 0.75;
  for (let k = 0; k < 16; k++) {
    const a = prefer + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
    dir.set(Math.sin(a) * R, R * UP, Math.cos(a) * R);
    const dist = dir.length(); dir.normalize();
    camRay.set(from, dir); camRay.far = dist + 0.6;
    let hit: THREE.Intersection | undefined;
    try { hit = camRay.intersectObjects(solidOnly, true).find((h) => (h.object as THREE.Mesh).isMesh && h.object.visible); } catch { hit = undefined; }
    const clear = hit ? hit.distance : dist + 1;
    if (clear > dist) { best = a; bestClear = clear; break; }
    if (clear > bestClear) { bestClear = clear; best = a; }
  }
  const r = Math.min(R * 1.25, Math.max(4, (bestClear - 0.6) / 1.25)); // (the clear distance is along the slope)
  camera.position.set(x + Math.sin(best) * r, 1.2 + r * UP, z + Math.cos(best) * r);
}
const cutAway: THREE.Object3D[] = [];
const rideNow = () => sharedNow(); // shared clock so everyone sees rides in the same place

function angleLerp(a: number, b: number, k: number) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * k;
}

/** Put a chick at a position; while `blend` runs it hops there instead of jumping. */
function place(c: Chick, x: number, y: number, z: number, ry: number, dt: number) {
  const p = c.root.position;
  if (c.blend > 0) {
    c.blend -= dt;
    const k = 1 - Math.exp(-7 * dt);
    p.x += (x - p.x) * k; p.z += (z - p.z) * k;
    p.y += (y - p.y) * k + Math.sin(Math.min(1, c.blend / 0.9) * Math.PI) * 0.08; // a little arc
    c.root.rotation.y = angleLerp(c.root.rotation.y, ry, k);
  } else {
    p.set(x, y, z); c.root.rotation.y = ry;
  }
}

/** A skater's board follows the slope under it (up a ramp, over the funbox): nose up, nose down. */
function skatePitch(c: Chick) {
  if (c.boat) return;
  const r = c.root, ry = r.rotation.y;
  if (!c.skate) { if (r.rotation.x) r.rotation.set(0, ry, 0); return; }
  const p = r.position, fx = Math.sin(ry) * 0.55, fz = Math.cos(ry) * 0.55;
  const dh = groundHeight(p.x + fx, p.z + fz) - groundHeight(p.x - fx, p.z - fz);
  r.rotation.set(r.rotation.x + (-Math.atan2(dh, 1.1) - r.rotation.x) * 0.35, ry, 0, 'YXZ');
}

/** The swans this frame: where each boat is, and everyone in them sat on its bench (rocking with it). */
function seatSwans(dt: number) {
  swans.update(dt, t, swanPilots());
  const views = swans.views;
  waterfun.setSwans(views);
  // where you walk up to board: the boat itself (it may be on its way back to the berth). The seat
  // beside the stick is only offered once someone has taken the stick, so the first aboard steers.
  const pilots = swanPilots();
  // Beside the jetty you board from the planks next to the boat (you walk up the middle of the
  // jetty, a couple of metres from a boat tied alongside); out on the water, from the boat itself.
  views.forEach((v, k) => {
    const d = SPOT_BY_ID[`swan${k}`], ps = SPOT_BY_ID[`swan${k}p`];
    const at = swans.fromJetty(k) < 2.3 ? swans.stepOff(k) : v;
    if (d) { d.x = at.x; d.z = at.z; d.ry = v.ry; }
    if (ps) { ps.x = pilots[k] ? at.x : 1e5; ps.z = at.z; ps.ry = v.ry; }
  });
  const seat = (c: Chick, a: string, spot: string | null | undefined) => {
    const b = swanSpot(spot), on = !!b && (b.passenger ? a === 'sit' : a === 'drive');
    if (!on) { if (c.boat) { c.boat = null; c.pedal = 0; c.root.rotation.set(0, c.root.rotation.y, 0); } return; }
    const v = views[b!.k];
    c.boat = { x: (b!.passenger ? 0.4 : -0.4) * SWAN_SCALE, z: -0.4 * SWAN_SCALE };
    if (b!.passenger) c.pedal = Math.min(1, v.speed / 1.6) * 0.8; // both pedal
    else if (me?.chick !== c) c.pedal = Math.min(1, v.speed / 1.4);
    if (c.blend > 0) return; // still climbing in
    c.root.position.set(v.x, v.y + 0.28 * SWAN_SCALE - 0.33, v.z); // the bench top is 0.28 up the (scaled) boat c.root.rotation.set(v.pitch, v.ry, v.roll, 'YXZ');
  };
  if (me) seat(me.chick, me.activity, me.spot);
  for (const r of remotes.values()) seat(r.chick, r.p.a, r.p.spot);
}

/** Put a scooter under a chick when it is driving one, take it away otherwise. */
function syncVehicle(c: Chick, activity: Activity, spot: string | null) {
  const sc = activity === 'drive' ? SCOOTERS.find((s) => s.id === spot) : undefined;
  const race = activity === 'drive' && spot?.startsWith('car:') ? spot.slice(4) : activity === 'drive' && isAuto(spot) ? spot! : '';
  if (race || (c as unknown as { _veh?: string })._veh?.startsWith('car:')) {
    const key = race ? `car:${race}` : '';
    if ((c as unknown as { _veh?: string })._veh === key) return;
    (c as unknown as { _veh?: string })._veh = key;
    c.setVehicle(race ? carModel(race) : null); c.car = !!race; c.skate = false;
    if (race) return;
  }
  const key = sc?.id ?? '';
  if ((c as unknown as { _veh?: string })._veh === key) return;
  (c as unknown as { _veh?: string })._veh = key;
  c.setVehicle(sc ? vehicleModel(sc, true) : null);
  c.skate = sc?.kind === 'skate';
}

/** A scooter was left somewhere: move the model and the spot you walk up to. */
function parkScooter(id: string, p: Parked) {
  moveParked(id, p.x, p.z, p.ry);
  const spot = SPOT_BY_ID[id];
  if (spot) { spot.x = p.x; spot.z = p.z; spot.ry = p.ry; }
}

const BODY_R = 0.55; // how wide a chick is (against walls and things)
let bodyR = BODY_R; // (a car's body is wider: see carCollide)
const PEER_GAP = 1.55; // how close two animals stand, centre to centre
let poolToast = 0;
function collide(x: number, z: number) {
  if (me && !me.chick.wear && inPool(x, z, 0.2) && !inPool(me.x, me.z, 0.2)) {
    if (performance.now() - poolToast > 2500) { poolToast = performance.now(); toast('要先換上泳衣才能下水喔（泳衣店在池邊）'); }
    return { x: me.x, z: me.z };
  }
  const push = (cx: number, cz: number, r: number, body = false) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), min = r + bodyR;
    if (d < min && d > 1e-4) { x = cx + (dx / d) * min; z = cz + (dz / d) * min; if (body) bumped = true; }
  };
  bumped = false;
  // indoors (the rooms are far out over the sea), a step never takes you out through a wall: whatever
  // pushes you, you stay in the room until you use its door
  const inRoomNow = me ? roomAt(me.x, me.z, 0.5) : null;
  for (let pass = 0; pass < 2; pass++) {
    for (const o of OBSTACLES) push(o.x, o.z, o.r);
    for (const o of world.colliders.circles) push(o.x, o.z, o.r);
    for (const o of npcs.circles()) { const now0 = me ? Math.hypot(me.x - o.x, me.z - o.z) : 9, lim = Math.min(o.r + BODY_R, now0); if (lim > 0.05) push(o.x, o.z, lim - BODY_R, true); }
    // other players are solid too (unless you've been pressing against one for a while: then you squeeze past)
    // (round bodies about 0.8 m across the middle: two standing side by side are ~1.55 m apart. A step can't
    // bring you closer than you already are, so if you did end up too close it never snaps you away.)
    // the town's cars, parked or driven by someone else: solid all along their length
    for (const c of carBodies()) { if (Math.abs(c.x - x) > 4 || Math.abs(c.z - z) > 4) continue; const a = carAxis(c, x, z); push(a.x, a.z, CAR_HALF.w); }
    if (performance.now() > squeezeUntil && me) for (const r of remotes.values()) if (r.chick.root.visible && (!r.p.spot || r.p.a === 'drive') && !isAuto(r.p.spot)) {
      const rp = r.chick.root.position, now0 = Math.hypot(me.x - rp.x, me.z - rp.z), lim = Math.min(PEER_GAP, now0);
      if (lim > 0.05) push(rp.x, rp.z, lim - BODY_R, true);
    }
    for (const c of courts.values()) if (nearCourtOf(c)) for (const o of c.circles()) push(o.x, o.z, o.r);
    for (const sg of world.colliders.segs) {
      // push away from the closest point on the wall
      const vx = sg.bx - sg.ax, vz = sg.bz - sg.az, l2 = vx * vx + vz * vz;
      const k = l2 ? Math.max(0, Math.min(1, ((x - sg.ax) * vx + (z - sg.az) * vz) / l2)) : 0;
      push(sg.ax + vx * k, sg.az + vz * k, sg.r);
    }
  }
  if (inRoomNow && me) {
    const r = inRoomNow, m = 0.6; // keep a body's width inside its walls
    x = Math.max(r.x - r.w / 2 + m, Math.min(r.x + r.w / 2 - m, x)); z = Math.max(r.z - r.d / 2 + m, Math.min(r.z + r.d / 2 - m, z));
  }
  const d = Math.hypot(x, z);
  // the pier and the jetties have ropes along their sides: in the water you swim round them, not under
  // their planks (which would cut through you), and from them you don't climb over into the sea
  const deck = (px: number, pz: number, pad: number) => onDock(px, pz, pad) || onJetty(px, pz, pad) || onBridge(px, pz, pad);
  const onDeck = !!me && deck(me.x, me.z, 0.1);
  if (me && !onDeck && inSea && deck(x, z, 0.9) && !deck(me.x, me.z, 0.9)) return { x: me.x, z: me.z };
  // (out on the pier or a jetty you keep to the planks: the edge is 0.15 m in from the side)
  if (onCircuit(x, z, 2)) { x = Math.max(CIRCUIT.x - CIRCUIT.w / 2 + 3, Math.min(CIRCUIT.x + CIRCUIT.w / 2 - 3, x)); z = Math.max(CIRCUIT.z - CIRCUIT.d / 2 + 3, Math.min(CIRCUIT.z + CIRCUIT.d / 2 - 3, z)); return { x, z }; }
  if (!roomAt(x, z, 0.5) && !onDock(x, z, -0.15) && !onJetty(x, z, -0.15) && !onVillage(x, z, -0.15) && d > WALK_RADIUS) {
    const wet = me?.chick.wear && me.activity === 'idle';
    if (wet && swimmable(x, z) && !onDeck) { /* in swimwear, into the sea */ }
    else if (wet && d <= SWIM_R && !onDeck) {
      // the float line round the swan boats: you swim along it, not under it
      if (performance.now() - poolToast > 4000) { poolToast = performance.now(); toast('浮球繩裡面是天鵝船的地方，不能游進去喔 🦢'); }
      return { x: me!.x, z: me!.z };
    } else if (wet && !onDeck) {
      if (performance.now() - poolToast > 4000) { poolToast = performance.now(); toast('再遠就太危險了，往回游吧 🏊'); }
      x = (x / d) * SWIM_R; z = (z / d) * SWIM_R;
    } else if (me && jettyAt(me.x, me.z, 0.4)) {
      // out along a jetty: its edges stop you, on the planks (no stepping off into the sea). (Checked
      // with a little more room than the edge it holds you to, so standing right on that edge counts.)
      const J = jettyAt(me.x, me.z, 0.4)!, q = shoreLocal(x, z), w = wfAt(Math.min(J.r1 - 0.5 - 0.15, q.r), Math.max(J.l - J.hw + 0.15, Math.min(J.l + J.hw - 0.15, q.l)));
      x = w.x; z = w.z;
    } else if (me && onVillage(me.x, me.z, 0.4)) {
      // on 小雞村 or its bridge: the bridge's railings and the islet's shore keep you on it
      const V = VILLAGE;
      if (x > V.bx1 + 0.5 && Math.hypot(x - V.x, z - V.z) > V.R - 1.35) { z = Math.max(-V.bw / 2 + 0.15, Math.min(V.bw / 2 - 0.15, z)); x = Math.max(V.bx1 - 1, Math.min(V.bx0 + 1, x)); }
      else { const dx = x - V.x, dz = z - V.z, dd = Math.hypot(dx, dz), R = V.R - 1.35; if (dd > R) { x = V.x + (dx / dd) * R; z = V.z + (dz / dd) * R; } }
    } else if (me && onDock(me.x, me.z, 0.4)) {
      // the same along the fishing pier
      const bx = DOCK.dir.x * DOCK.r0, bz = DOCK.dir.z * DOCK.r0;
      const tt = Math.min(DOCK.len - 0.15, (x - bx) * DOCK.dir.x + (z - bz) * DOCK.dir.z), ll = Math.max(-DOCK.w / 2 + 0.15, Math.min(DOCK.w / 2 - 0.15, (x - bx) * DOCK.side.x + (z - bz) * DOCK.side.z));
      const w = dockAt(tt, ll); x = w.x; z = w.z;
    } else {
      x = (x / d) * WALK_RADIUS; z = (z / d) * WALK_RADIUS;
      if (me && me.activity === 'idle' && !me.chick.wear && performance.now() - poolToast > 9000) { poolToast = performance.now(); toast('要先換上泳衣才能下海喔（碼頭旁的潛水店、海灘泳衣店都有）'); }
    }
  }
  return { x, z };
}

/** standing inside someone (arrived at the same spot, or after squeezing past): step apart, gently */
function separate(dt: number) {
  if (!me) return;
  let nx = 0, nz = 0;
  for (const r of remotes.values()) {
    if (!r.chick.root.visible || (r.p.spot && r.p.a !== 'drive')) continue;
    const rp = r.chick.root.position, dx = me.x - rp.x, dz = me.z - rp.z, d = Math.hypot(dx, dz);
    if (d >= PEER_GAP) continue;
    // exactly on top of each other: each goes its own way (by who's who, so the two don't pick the same way)
    const a = d > 1e-3 ? Math.atan2(dx, dz) : (me.id < r.p.id ? 0 : Math.PI) + 0.7;
    const k = Math.min(PEER_GAP - d, 1.2 * dt);
    nx += Math.sin(a) * k; nz += Math.cos(a) * k;
  }
  // and the same with the island's animals (should one ever end up on top of you, you ease apart)
  for (const o of npcs.circles()) {
    const dx = me.x - o.x, dz = me.z - o.z, d = Math.hypot(dx, dz);
    if (d >= PEER_GAP) continue;
    const a = d > 1e-3 ? Math.atan2(dx, dz) : 0.7, k = Math.min(PEER_GAP - d, 1.2 * dt);
    nx += Math.sin(a) * k; nz += Math.cos(a) * k;
  }
  if (!nx && !nz) return;
  const p = collide(me.x + nx, me.z + nz);
  me.x = p.x; me.z = p.z;
}

let lastFrameAt = 0;
/** last time the player touched or pressed anything: a phone left idle draws fewer frames */
let lastInputAt = performance.now();
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => { lastInputAt = performance.now(); }, { passive: true, capture: true });
/** phone frame budget watch: seconds of frames that took too long, and when the last step down was */
const heat = { slow: 0, n: 0, shadowTick: 0 };
function frame(frameAt = performance.now()) {
  if (me) ensureAt(me.x, me.z); // (however you got into a room, it's there: lazy.ts)
  // On a phone, 30 frames a second is smooth for walking about and roughly halves the work (and so
  // the heat and the battery): a phone screen asks for 60 or even 120. The band and the mini-games,
  // where timing matters, get every frame.
  const busy = rhythm.active || hoop.active || mg.open || fighting();
  // left alone for a while (reading chat, watching the sea), 20 frames a second is plenty
  const fps = !isTouch || busy ? 0 : frameAt - lastInputAt > 15000 ? 20 : 30;
  if (fps && frameAt - lastFrameAt < 1000 / (fps + 1)) { requestAnimationFrame(frame); return; }
  // a phone that can't even keep 30 up (frames 50 ms apart and more, most of 3 s) is working
  // flat out and heating up: draw at a lower resolution
  if (isTouch && lastFrameAt) {
    heat.n++; if (frameAt - lastFrameAt > (fps === 20 ? 75 : 50)) heat.slow++;
    if (heat.n >= 90) {
      if (heat.slow > 60 && prStep < PR_STEPS.length - 1) { prStep++; renderer.setPixelRatio(Math.min(devicePixelRatio, PR_STEPS[prStep])); resize(); }
      heat.n = heat.slow = 0;
    }
  }
  lastFrameAt = frameAt;
  const realDt = Math.min(clock.getDelta(), 0.05), dt = realDt * juice.scale();
  juice.update(realDt);
  t += dt;
  const camDir = camera.position.clone().sub(controls.target).setY(0).normalize();

  if (preview) {
    preview.root.rotation.y = previewRy ?? Math.sin(t * 0.6) * 0.5;
    preview.update(dt, t, fx, camDir);
  }

  if (me) {
    // movement relative to the camera
    const mv = autoSwimMv(camDir) ?? input.move(); if (trip) { mv.x = 0; mv.y = 0; }
    const myBoat = swanSpot(me.spot) && (me.activity === 'drive' || me.activity === 'sit') ? swanSpot(me.spot) : null;
    const carMode = inMyCar() || inTownCar();
    if (inMyCar()) driveCar(dt); else if (carMode) driveTown(dt);
    const moving = !carMode && slideT < 0 && !wade && !myBoat && Math.hypot(mv.x, mv.y) > 0.1;
    const SPEED = me.activity === 'drive' ? (me.spot?.startsWith('bike') ? (mv.run ? 8 : 6) : me.spot?.startsWith('skate') ? (mv.run ? 9 : 7) : mv.run ? 13 : 10) : inSea?.swim ? (strokeOn() ? stroke.speed() : mv.run ? 3.2 : 2.3) : inSea && inSea.depth > 0.3 ? 2.8 : mv.run ? RUN : WALK; // water slows you: wading, then swimming
    if (moving && performance.now() < tripUntil) { /* on the ground for a moment */ }
    else if (moving && fighting()) {
      // in a bout the joystick is your footwork: move about inside the ropes (認輸 to leave)
      const fwd = camDir.clone().negate(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const dir = fwd.multiplyScalar(mv.y).add(right.multiplyScalar(mv.x));
      ringOff.x += dir.x * 2.6 * dt; ringOff.z += dir.z * 2.6 * dt;
    }
    else if (moving) {
      if (me.activity !== 'idle' && me.activity !== 'drive') standUp();
      const fwd = camDir.clone().negate();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const dir = fwd.multiplyScalar(mv.y).add(right.multiplyScalar(mv.x));
      const p = collide(me.x + dir.x * SPEED * dt, me.z + dir.z * SPEED * dt);
      me.x = p.x; me.z = p.z;
      me.ry = angleLerp(me.ry, Math.atan2(dir.x, dir.z), 1 - Math.exp(-12 * dt));
      if (bumped && me.activity === 'drive' && performance.now() - lastTrip > 3000) {
        // riding into someone on a scooter or bike: you tumble off, and it's left lying where it stopped
        lastTrip = performance.now(); tripUntil = lastTrip + 1800; pressT = 0;
        const bike = me.spot?.startsWith('bike');
        standUp();
        me.x -= Math.sin(me.ry) * 0.9; me.z -= Math.cos(me.ry) * 0.9; // thrown off backwards, clear of it
        me.chick.playEmote('trip'); net?.send({ t: 'emote', e: 'trip' });
        toast(bike ? '哎呀！騎腳踏車撞到人摔倒了 😵 騎慢一點喔' : me.spot?.startsWith('skate') ? '哎呀！滑板撞到人摔倒了 😵 滑慢一點喔' : '哎呀！騎機車撞到人摔車了 😵 騎慢一點喔', 3000);
      } else if (bumped && me.activity === 'idle') {
        pressT += dt;
        // running into someone knocks you over (not too often)
        if (mv.run && performance.now() - lastTrip > 5000) {
          lastTrip = performance.now(); tripUntil = lastTrip + 1600; pressT = 0;
          me.chick.playEmote('trip'); net?.send({ t: 'emote', e: 'trip' }); toast('哎呀！撞到了 😵 跑慢一點喔');
        } else if (pressT > 1.2) { squeezeUntil = performance.now() + 1500; pressT = 0; } // let them squeeze past
      } else pressT = Math.max(0, pressT - dt);
    }
    if (myBoat && !myBoat.passenger) {
      // at the stick of a swan: the stick says where to go, the boat gets there at a boat's pace
      const fwd = camDir.clone().negate(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const dir = fwd.multiplyScalar(mv.y).add(right.multiplyScalar(mv.x));
      // pedalling home by itself, until you take the stick again or it's there
      if (Math.hypot(mv.x, mv.y) > 0.1) swanHome = false;
      if (swanHome) {
        const h = swans.homeDir(myBoat.k);
        if (h) dir.set(h.x, 0, h.z); else { swanHome = false; toast('回到碼頭了，可以下船囉 🦢'); }
      }
      const p = swans.steer(myBoat.k, dt, { x: dir.x, z: dir.z }, t);
      me.x = p.x; me.z = p.z; me.ry = p.ry; me.chick.pedal = p.pedal;
    } else if (myBoat) {
      // beside a friend who steers: wherever their boat goes
      const v = swans.pose(myBoat.k);
      me.x = v.x; me.z = v.z; me.ry = v.ry;
    }
    if (!carMode) me.chick.moving = moving;
    syncVehicle(me.chick, me.activity, me.spot);
    me.chick.running = moving && mv.run;
    let my = groundHeight(me.x, me.z);
    if (myBoat) my = SEA_Y + 0.07; // down on the bench, on the water
    { const hy = me.activity !== 'idle' ? homeSeatY(me.spot) : null; if (hy !== null) my = hy; } // (up on a seat at home, or in bed)
    {
      const was = inSea;
      inSea = !myBoat && slideT < 0 && !wade && me.activity === 'idle' ? seaStand(me.x, me.z, !!was?.swim) : null;
      if (inSea) {
        my = inSea.y;
        // the swells roll in toward the beach: as a crest passes it gives you a gentle push shoreward
        const push = Math.max(0, inSea.crest - 0.6) / 0.4 * (0.35 + 0.65 * inSea.shoal) * (inSea.swim ? 1.1 : 0.6);
        if (push > 0.01) { const d = Math.hypot(me.x, me.z), p = collide(me.x - (me.x / d) * push * dt, me.z - (me.z / d) * push * dt); me.x = p.x; me.z = p.z; }
        if (inSea.swim && !was?.swim) { // in you go
          for (let k = 0; k < 8; k++) fx.spawn(k % 2 ? '∘' : '💦', '#e6f7ff', new THREE.Vector3(me.x, inSea.surface + 0.3, me.z), new THREE.Vector3(Math.cos(k) * 0.9, 1.1 + (k % 3) * 0.3, Math.sin(k) * 0.9), 0.9, 0.6);
          if (performance.now() - seaToast > 20000) { seaToast = performance.now(); toast('游起來了 🏊 浪來的時候會把你往岸邊推一點'); }
        }
      }
    }
    if (me.activity === 'ride' && me.spot) {
      const p = seatPose(me.spot, rideNow());
      if (p) { me.x = p.x; me.z = p.z; me.ry = p.ry; my = p.y; }
    }
    if (slideT >= 0) {
      // down the chute, faster and faster, then splash
      slideT += dt;
      const curve = slideSea ? seaSlideCurve : slideCurve;
      const u = Math.min(1, (slideT / (slideSea ? 3.0 : 2.4)) ** 1.3), p = curve.getPointAt(u), tg = curve.getTangentAt(u);
      me.x = p.x; me.z = p.z; my = p.y - 0.6; me.ry = Math.atan2(tg.x, tg.z); // sitting in the bottom of the open chute
      if (u >= 1) {
        slideT = -1; me.chick.activity = 'idle';
        for (let k = 0; k < 12; k++) fx.spawn(k % 2 ? '∘' : '💦', '#bff0ff', new THREE.Vector3(p.x, slideSea ? SEA_Y + 0.4 : 0.4, p.z), new THREE.Vector3(Math.cos(k) * 1.6, 2 + (k % 3) * 0.5, Math.sin(k) * 1.6), 1.0, 0.8);
        toast(slideSea ? '噗通！💦 自己游回岸邊吧（也可以在海裡多游一下）' : '噗通！💦');
        if (slideSea) { me.chick.blend = 0; net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry }); lastSent = { x: me.x, z: me.z, ry: me.ry }; }
      }
    }
    if (wade) {
      // swim back to the beach from where the slide dropped you, then walk up onto the sand
      wade.t += dt;
      // in water deep enough you swim (head above the surface); once your feet touch the sand you
      // wade, and on the beach you walk
      const u = Math.min(1, wade.t / 4.2), to = SEA_SLIDE.land;
      me.x = wade.from.x + (to.x - wade.from.x) * u; me.z = wade.from.z + (to.z - wade.from.z) * u;
      const bed = shelfY(me.x, me.z), depth = SEA_Y - bed;
      wadeSwim = depth > 0.5;
      my = wadeSwim ? SEA_Y - 0.55 : bed < 0 ? bed : groundHeight(me.x, me.z);
      me.ry = Math.atan2(to.x - wade.from.x, to.z - wade.from.z);
      me.chick.moving = !wadeSwim;
      if (u >= 1) { wade = null; wadeSwim = false; my = groundHeight(me.x, me.z); }
    }
    if (me.activity === 'idle' && !me.spot && slideT < 0 && !wade && !fighting() && performance.now() > squeezeUntil) separate(dt);
    place(me.chick, me.x, my, me.z, me.ry, dt);
    me.chick.swimming = (slideT < 0 && !!me.chick.wear && inPool(me.x, me.z)) || (!!wade && wadeSwim) || !!inSea?.swim;
    me.chick.diving = inReef(me.x, me.z);
    me.chick.update(dt, t, fx, camDir);

    sendT += dt;
    const changed = Math.abs(me.x - lastSent.x) + Math.abs(me.z - lastSent.z) > 0.02 || Math.abs(me.ry - lastSent.ry) > 0.05;
    // remember where you are (not in the water or under the sea, where you'd need swimwear)
    if (performance.now() - placeT > 2000) { placeT = performance.now(); savePlace(); }
    if (pvp && me.spot && sendT > 0.15) {
      // in a bout with a player: tell them where you stand in the ring (your mark, not footwork)
      const sp = SPOT_BY_ID[me.spot], bx = sp.x + ringOff.x, bz = sp.z + ringOff.z;
      if (Math.abs(bx - lastSent.x) + Math.abs(bz - lastSent.z) > 0.05 || Math.abs(me.ry - lastSent.ry) > 0.15) { sendT = 0; lastSent = { x: bx, z: bz, ry: me.ry }; net?.send({ t: 'move', x: bx, z: bz, ry: me.ry }); }
    }
    // (in a car: about 16 a second, steady, well inside the server's 20)
    if (changed && (me.activity === 'idle' || me.activity === 'drive') && (carMode ? sendT > 0.06 : sendT > 0.11 || !moving)) {
      sendT = 0;
      lastSent = { x: me.x, z: me.z, ry: me.ry };
      net?.send({ t: 'move', x: me.x, z: me.z, ry: me.ry });
    }

    // camera follows the player
    const inShop = shopRoomAt(me.x, me.z) !== null;
    // indoors: stay inside the room, and below its ceiling
    const inGym = !inShop && !inHall(me.x, me.z) && roomAt(me.x, me.z) !== null;
    controls.maxDistance = trip ? 1e4 : inHall(me.x, me.z) ? 9 : inShop ? 10 : inGym ? 14 : 22;
    controls.minPolarAngle = Math.PI * 0.12;
    const atMovie = me.activity === 'sit' && !!me.spot?.startsWith('cine'); // look up at the screen
    const target = fighting() ? fightMid() : new THREE.Vector3(me.x, (atMovie ? 3.3 : 1.2) + my, me.z);
    if (lastTarget.lengthSq() === 0) lastTarget.copy(target);
    const nt = controls.target.clone().lerp(target, 1 - Math.exp(-8 * dt));
    camera.position.add(nt.clone().sub(controls.target));
    controls.target.copy(nt);
    lastTarget.copy(target);
    if (camTurn && comfort) camTurn = null; // in comfort mode the camera only moves when you move it
    if (camTurn) {
      camTurn.t -= dt;
      const off = camera.position.clone().sub(controls.target);
      let r = Math.hypot(off.x, off.z);
      // turning round gently: a quick swing of the whole view is what makes people dizzy on a phone
      if (camTurn.dist) r += (camTurn.dist - r) * (1 - Math.exp(-1.8 * dt));
      const a = angleLerp(Math.atan2(off.x, off.z), camTurn.ry, 1 - Math.exp(-2.2 * dt));
      const oy = camTurn.h === undefined ? off.y : off.y + (camTurn.h - off.y) * (1 - Math.exp(-1.8 * dt));
      camera.position.set(controls.target.x + Math.sin(a) * r, controls.target.y + oy, controls.target.z + Math.cos(a) * r);
      if (camTurn.t <= 0) camTurn = null;
    }
    if (debugLook) { controls.target.set(debugLook[0], debugLook[1], debugLook[2]); camera.position.set(debugLook[3], debugLook[4], debugLook[5]); }
    else if (tripCamera()) { camTurn = null; }
    else if (inMyCar() || inTownCar()) {
      // behind the car and a little above, swinging round after it as it turns (a town car a little closer)
      camTurn = null;
      const back = inTownCar() ? 9 : 11, up = inTownCar() ? 4.0 : 4.6, gy = groundHeight(me.x, me.z);
      const want = new THREE.Vector3(me.x - Math.sin(me.ry) * back, gy + up, me.z - Math.cos(me.ry) * back);
      camera.position.lerp(want, 1 - Math.exp(-5 * dt)); controls.target.set(me.x + Math.sin(me.ry) * 3, 1.4, me.z + Math.cos(me.ry) * 3);
    }
    else if (muay.fight || pvp) {
      // ringside view: both fighters side by side, like watching from the front row
      camTurn = null;
      const k = 1 - Math.exp(-4 * dt), R = MUAY_RING;
      const mid = fightMid(); camera.position.lerp(new THREE.Vector3(mid.x - 0.5, R.h + 3.0, mid.z + 8.2), k); // ringside, following the two of you
    }
    sun.position.set(me.x + 6, 14, me.z + 8);
    sun.target.position.set(me.x, 0, me.z);
    updateActionButton();
    returnGear();
  }

  // remote players
  const now = performance.now();
  // who is playing what on stage, and how far away each part is from me
  const partDist: Record<string, number> = {};
  const playing = (part: string | null | undefined, x: number, z: number) => {
    if (!part || !me) return;
    partDist[part] = Math.min(partDist[part] ?? Infinity, Math.hypot(x - me.x, z - me.z));
  };
  const partOf = (a: string, spot: string | null | undefined) => (a === 'drum' ? 'drum' : a === 'play' && BAND_LABEL[spot ?? ''] ? spot : null);
  for (const r of remotes.values()) {
    const c = r.chick, pos = c.root.position;
    c.swimming = !!c.wear && (inPool(pos.x, pos.z) || (c.activity === 'idle' && !!seaStand(pos.x, pos.z, c.swimming)?.swim));
    c.diving = inReef(pos.x, pos.z);
    const k = 1 - Math.exp(-10 * dt);
    const pose = c.activity === 'ride' && r.p.spot ? seatPose(r.p.spot, rideNow()) : null;
    if (pose) {
      place(c, pose.x, pose.y, pose.z, pose.ry, dt); c.moving = false;
    } else if (c.blend > 0) {
      place(c, r.tx, c.activity === 'idle' ? standY(r.tx, r.tz, c.swimming) : groundHeight(r.tx, r.tz), r.tz, r.try, dt);
    } else {
      const gap = Math.hypot(r.tx - pos.x, r.tz - pos.z);
      pos.x += (r.tx - pos.x) * k; pos.z += (r.tz - pos.z) * k;
      pos.y = c.activity === 'idle' ? standY(pos.x, pos.z, c.swimming) : groundHeight(pos.x, pos.z); // wading or swimming in the sea, or on the ground
      { const hy = c.activity !== 'idle' ? homeSeatY(r.p.spot) : null; if (hy !== null) pos.y = hy; }
      c.root.rotation.y = angleLerp(c.root.rotation.y, r.try, k);
      c.moving = (c.activity === 'idle' || c.activity === 'drive') && (gap > 0.05 || now - r.lastMove < 180);
      syncVehicle(c, c.activity, r.p.spot);
      c.running = c.moving && gap > 0.6;
    }
    // inside a home: only its owner sees it (each player's home is their own)
    c.root.visible = !(Math.abs(pos.x - HOME_ROOM.x) <= HOME_ROOM.w / 2 + 1 && Math.abs(pos.z - HOME_ROOM.z) <= HOME_ROOM.d / 2 + 1) || (!!r.p.hm && r.p.hm === homeNow?.hm);
    c.setInstrument(c.activity === 'play' ? r.p.spot : c.activity === 'fish' ? 'rod' : null);
    c.rhythm = !!partOf(c.activity, r.p.spot);
    c.update(dt, t, fx, camDir);
    if (c.root.visible) playing(partOf(c.activity, r.p.spot), pos.x, pos.z);
  }
  if (me) { me.chick.setInstrument(me.activity === 'play' ? me.spot : me.activity === 'fish' ? 'rod' : null); playing(partOf(me.activity, me.spot), me.x, me.z); }
  seatSwans(dt);
  if (me) skatePitch(me.chick);
  for (const r of remotes.values()) skatePitch(r.chick);
  {
    const mine = me ? partOf(me.activity, me.spot) : null, part = isPart(mine) ? mine : null;
    rhythm.set(part); band.mine = part; if (me) me.chick.rhythm = !!part;
    rhythm.update();
    hoop.update();
  }
  // the live band: every part on the shared clock, louder the closer you are
  const vols: BandVolumes = {};
  for (const [p, d] of Object.entries(partDist)) vols[p as keyof BandVolumes] = Math.max(0, 1 - d / 22) ** 1.5;
  band.vol = vols;
  // the backing band: heard while someone is on stage, louder the nearer you are
  band.stageVol = me && Object.keys(partDist).length ? Math.max(0, 1 - Math.hypot(me.x - STAGE.x, me.z - STAGE.z) / 26) ** 1.5 : 0;
  music.duck(band.playing && drums.enabled);
  for (const [id, prop] of standProps) prop.visible = !(id in partDist) && ![...remotes.values()].some((r) => r.p.spot === id);
  if (me && me.spot && standProps.has(me.spot)) standProps.get(me.spot)!.visible = false;

  world.update(rideNow(), Object.keys(partDist).length > 0, camera.position, sky.night);
  tram.update(rideNow(), dt, fx);
  hallRoom.visible = !!me && inHall(me.x, me.z, 3);
  gym.update(t, dt, me ? roomAt(me.x, me.z, 3)?.id ?? null : null, fx, camDir, me, new Set([...(me?.activity === 'play' && me.spot ? [me.spot] : []), ...[...remotes.values()].filter((r) => r.p.a === 'play' && r.p.spot).map((r) => r.p.spot!)]));
  world.conf.update(t, me ? roomAt(me.x, me.z, 3)?.id ?? null : null, dt, fx, camDir, rideNow(), me?.spot === 'podium' || [...remotes.values()].some((r) => r.p.spot === 'podium'));
  library.update(t, dt, me ? roomAt(me.x, me.z, 3)?.id ?? null : null, fx, camDir, me);
  muay.update(t, dt, me ? roomAt(me.x, me.z, 3)?.id ?? null : null, fx, camDir, me);
  pvpTick(t, dt);
  if (muay.fight && (!me || me.spot !== 'ringmt')) { muay.stop(me?.chick ?? null); fightHud(false); }
  if (muay.fight && me) {
    updateFightHud();
    // your footwork: step in when you strike, get knocked back when hit, a light bounce
    const op = muay.oppPos();
    if (op) fightStance('ringmt', op.x, op.z, muay.meStep, muay.meKnock, t);
  }
  // fishing: start when you sit on the pier, stop when you get up; draw everyone's lines
  if (me && me.activity === 'fish' && !fishing.active && me.spot) fishing.start(me.spot);
  if (me && me.activity !== 'fish' && fishing.active) fishing.stop();
  {
    const fishers: { id: string; chick: Chick; spot: string | null; me: boolean }[] = [];
    if (me?.activity === 'fish') fishers.push({ id: me.id, chick: me.chick, spot: me.spot, me: true });
    for (const r of remotes.values()) if (r.chick.activity === 'fish' && r.chick.root.visible) fishers.push({ id: r.p.id, chick: r.chick, spot: r.p.spot, me: false });
    fishing.update(dt, t, fishers, fx, camDir, me);
    updateCatch(dt, t);
  }
  gym.windows.emissive.set('#ffe7a8').multiplyScalar(sky.night * 0.8); gymWindowNight(sky.night);
  for (const m of gymInside) m.color.set('#eeeeee').lerp(new THREE.Color('#ffe2b0'), sky.night);
  updateFlying(dt);
  for (const sc of [...SCOOTERS, ...STREET_CARS]) setParked(sc.id, !(me?.spot === sc.id || [...remotes.values()].some((r) => r.p.spot === sc.id)));
  exchange.update(dt); tickClocks(sharedNow()); exchangeClock(sharedNow()); exchangeLights(sky.night); hallSky(sky.night); muayLights(sky.night);
  if (!clovers) clovers = new Clovers(scene, cloverOk);
  clovers.update(sharedNow(), t, me, fx);
  cloverHint(t);
  trafficTick(dt);
  npcs.update(dt, t, rideNow(), me, fx, camDir, [...remotes.values()].filter((r) => r.chick.root.visible && !r.p.spot).map((r) => r.chick.root.position), npcOutOfCars);
  festDeco.update(dt, t, sky.night, camera.position, me);
  {
    const now = sharedNow();
    const chickOf = (id: string) => (id === me?.id ? me.chick : remotes.get(id)?.chick);
    const myRoom = me ? roomAt(me.x, me.z)?.id ?? null : null;
    for (const c of courts.values()) {
      // indoor courts live far out over the sea: only show them on their own floor
      c.group.visible = !c.room || c.room === myRoom;
      if (!c.group.visible) continue;
      if (!nearCourtOf(c) && !c.state.cur) continue; // nobody around and no game: nothing to animate
      c.update(dt, t, now, chickOf, fx, camDir, me?.id ?? null);
      // tell the server when the ball has landed unreturned (or a new game is due)
      if (nearCourtOf(c) && c.due(now) && now - vbPoke > 0.7) { vbPoke = now; net?.send({ t: 'vb', k: 'land', c: c.def.id }); }
    }
  }
  sky.update(t, controls.target);
  scenery.update(t, (scene.fog as THREE.Fog).color, sky.night, !!me && !!roomAt(me.x, me.z));
  fireflies.update(t, sky.night, !!me && !!roomAt(me.x, me.z));
  windowGlass.userData.plain = false; windowGlass.emissive.set('#ffc86b').multiplyScalar(sky.night * 0.9);
  lampGlass.color.set('#fff1cf').lerp(new THREE.Color('#ffc45e'), sky.night);
  lampPool.opacity = sky.night * 0.55;
  parkGlow.color.set('#f4f6fb').lerp(new THREE.Color('#ffe3a0'), sky.night); for (const m of slideRings) m.opacity = 0.45 + sky.night * 0.5;
  confInside.color.set('#e8e8ea').lerp(new THREE.Color('#ffe0a8'), sky.night); confStrip.color.set('#f4f6fb').lerp(new THREE.Color('#fff0c8'), sky.night);
  libraryGlass.color.set('#f3ead8').lerp(new THREE.Color('#ffc977'), sky.night);
  kioskBulb.color.set('#fff1cf').lerp(new THREE.Color('#ffc45e'), sky.night); signLamp.color.set('#f4efe3').lerp(new THREE.Color('#ffb84d'), sky.night);
  spaCandle.color.set('#f6e6c8').lerp(new THREE.Color('#ffb45a'), sky.night);
  shrineWindow.color.set('#fff4dc').lerp(new THREE.Color('#ffc977'), sky.night); shrineLantern.userData.plain = false; shrineLantern.emissive.set('#ff9a3c').multiplyScalar(sky.night * 0.7);
  carouselBulbs.color.setScalar(0.75 + sky.night * 0.45);
  phoneGlass.color.set('#cfe6ee').lerp(new THREE.Color('#ffcf7a'), sky.night);
  stageBulbs.color.set('#fff6dc').lerp(new THREE.Color('#ffd27a'), sky.night);
  if (me && roomAt(me.x, me.z)) { hemi.intensity = 2.3; hemi.color.set('#ffffff'); hemi.groundColor.set('#ffe9d6'); } // indoors stays bright
  // under the sea: blue haze that swallows the far side of the reef
  const underSea = !!me && inReef(me.x, me.z), fog = scene.fog as THREE.Fog;
  reef.update(t, dt, underSea, fx, camDir);
  waterfun.slide.visible = !!me && roomAt(me.x, me.z)?.id === 'gym4';
  // the sound of the sea: loudest on the beach, fading out ~30 m inland, never indoors
  if (me) {
    const shore = Math.min(Math.abs(Math.hypot(me.x, me.z) - ISLAND_RADIUS), Math.abs(Math.hypot(me.x - VILLAGE.x, me.z - VILLAGE.z) - VILLAGE.R)), indoors = !!roomAt(me.x, me.z);
    sea.update(indoors ? 0 : Math.max(0, Math.min(1, 1 - (shore - 6) / 26)), sharedNow());
  }
  waterfun.update(t, dt, rideNow(), fx, camDir, !!me && Math.hypot(me.x - WATERFUN.center.x, me.z - WATERFUN.center.z) < 70, me);
  if (underSea) { fog.color.set('#1a6aa0'); fog.near = 2; fog.far = 30; hemi.intensity = 1.7; hemi.color.set('#cdeeff'); hemi.groundColor.set('#5fa8d8'); }
  else if (trip) { fog.near = 260; fog.far = 760; } // (the whole way across in view, up there)
  else if (fog.near !== 90) { fog.near = 90; fog.far = 230; }
  town.update(t, sky.night, dt, fx, camDir, me);
  village.update(sky.night, camera.position, !!me && roomAt(me.x, me.z)?.id === 'home');
  { const atCircuit = !!me && onCircuit(me.x, me.z, 40); circuit.update(raceNow(), raceS?.start ?? null, atCircuit); aiUpdate(dt, t, camDir); raceHud(); carHud();
    swimHold(); swimTrack(); if (strokeOn()) stroke.tick(dt); stroke.hud(); swimCourse.update(t, (x, z) => seaStand(x, z, true)?.surface ?? SEA_Y, inSwim() && mySwimDone === null && raceNowSwim() >= swimS!.start! ? mySwimCp : null); swimAiUpdate(dt, camDir); swimHud();
    // out at the circuit the island is far beyond the fog: don't draw it
    // indoors nothing past the room's own walls can be seen: draw no further (the rest of the island,
    // and every other room, were being drawn behind the walls)
    const inRm = me && !trip ? roomAt(me.x, me.z) : null;
    const far = inRm ? Math.hypot(inRm.w, inRm.d) + 8 : atCircuit && !trip ? 420 : 1000; /* (still past the sky dome, r 380) */ if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); } }
  if (me && account.signedIn && net && Math.hypot(me.x - VILLAGE.x, me.z - VILLAGE.z) < 90 && performance.now() - villageAsked > 60_000) { villageAsked = performance.now(); net.send({ t: 'frList' }); }
  hangouts.update(t, dt, sky.night, fx, camDir, me);
  skatePark.update(sky.night);
  // the circuit's island built and its shaders compiled while you walk up to the ferry, so the
  // crossing doesn't stall on it
  if (!circuitWarm && me && Math.hypot(me.x - RACE_STOP.x, me.z - RACE_STOP.z) < 35) {
    circuitWarm = true;
    setTimeout(() => {
      if (needsBuild(RACE_ARRIVE.x, RACE_ARRIVE.z)) ensureAt(RACE_ARRIVE.x, RACE_ARRIVE.z);
      const r = circuit.root, was = r.visible; r.visible = true;
      void renderer.compileAsync(r, camera, scene as THREE.Scene).catch(() => {});
      r.visible = was;
    }, 60);
  }
  minimap.setMode(me && onCircuit(me.x, me.z, 40) ? 'circuit' : me && Math.hypot(me.x - VILLAGE.x, me.z - VILLAGE.z) < VILLAGE.R + 8 ? 'village' : 'main');
  errandTick(t); tvTick(); tutTick(); eventTick(dt);
  // (the home's hanging lamp out of the way when the camera is right up against it)
  if (village.pendant) { const pw = village.pendant.getWorldPosition(_pv).setY(HOME_H - 0.9); village.pendant.visible = camera.position.distanceTo(pw) > 1.0; }
  minimap.draw(me ? { x: me.x, z: me.z, ry: me.ry } : null, [...remotes.values()].filter((r) => r.chick.root.visible).map((r) => r.chick.root.position));
  fx.update(dt);
  if (fly) flyTick(realDt); else controls.update();
  labelCam.copy(camera.position);
  const wantFov = baseFov * (me && roomAt(me.x, me.z) ? INDOOR_WIDE : 1);
  if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  // The orbit camera is left untouched between frames; what we render may differ:
  // pulled in front of walls, or (lying down) looking up from the chick's head.
  const saved = camera.position.clone();
  if (juice.shakeK > 0.01) { const k = juice.shakeK; camera.position.add(new THREE.Vector3((Math.random() - 0.5) * k * 0.5, (Math.random() - 0.5) * k * 0.4, (Math.random() - 0.5) * k * 0.5)); juice.shakeK *= Math.exp(-realDt * 10); } else juice.shakeK = 0;
  if (me) {
    // don't let walls or pillars come between you and the camera
    // indoors, the camera never leaves the room or rises above its ceiling, so you never see outside
    const room = roomAt(controls.target.x, controls.target.z);
    if (room) {
      const ceiling = room.id === 'hall' ? 8.6 : room.id.startsWith('gym') || room.id === 'conf' ? 6.6 : room.id === 'reef' ? 7.6 : room.id === 'lib' ? 5.9 : room.id === 'muay' ? 5.6 : room.id === 'home' ? HOME_H - 0.2 : 4.1;
      camera.position.x = Math.min(room.x + room.w / 2 - 0.4, Math.max(room.x - room.w / 2 + 0.4, camera.position.x));
      camera.position.z = Math.min(room.z + room.d / 2 - 0.4, Math.max(room.z - room.d / 2 + 0.4, camera.position.z));
      camera.position.y = Math.min(ceiling, camera.position.y);
      camera.lookAt(controls.target);
    }
    // (measured from where the camera actually ends up)
    const dir = camera.position.clone().sub(controls.target), dist = dir.length();
    dir.normalize();
    camRay.set(controls.target, dir); camRay.far = trip ? 0 : dist; // (high over the sea on the shuttle trip, nothing to keep clear of)
    for (const h of trip ? [] : camRay.intersectObjects(cameraBlockers, false)) {
      // indoor walls are cut away for this frame; anything else pulls the camera in front of it
      if (h.object.userData.cutaway) { for (const o of [h.object, ...h.object.userData.decor]) { o.visible = false; cutAway.push(o); } continue; }
      camera.position.copy(controls.target).addScaledVector(dir, Math.max(0.5, h.distance - 0.3));
      break;
    }
  }
  const lying = me?.activity === 'lie';
  if (lying && !wasLying) {
    // start the drag-to-look view straight up, toward your feet
    const fwd = new THREE.Vector3(Math.sin(me!.ry), 0, Math.cos(me!.ry));
    camera.position.copy(controls.target).addScaledVector(fwd, -1).add(new THREE.Vector3(0, 8, 0));
    saved.copy(camera.position);
  }
  wasLying = lying;
  skyView += ((lying ? 1 : 0) - skyView) * (1 - Math.exp(-2.2 * dt));
  if (me && skyView > 0.002) {
    // dragging still works: the orbit angles become where you look
    const off = saved.clone().sub(controls.target);
    const az = Math.atan2(off.x, off.z) + Math.PI;
    const polar = Math.acos(Math.min(1, Math.max(-1, off.y / off.length())));
    const f = (polar - controls.minPolarAngle) / (controls.maxPolarAngle - controls.minPolarAngle);
    const el = 1.45 - Math.min(1, Math.max(0, f)) * 1.25; // from almost straight up down to the horizon
    const lookDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const fwd = new THREE.Vector3(Math.sin(me.ry), 0, Math.cos(me.ry));
    const head = new THREE.Vector3(me.x, 0.86, me.z).addScaledVector(fwd, -1.07); // where the head ends up when lying back
    const eye = head.clone().add(new THREE.Vector3(0, 1.1, 0));
    const k = skyView * skyView * (3 - 2 * skyView);
    camera.position.lerp(eye, k);
    camera.lookAt(controls.target.clone().lerp(eye.clone().addScaledVector(lookDir, 10), k));
  }
  me?.chick.setTagVisible(skyView < 0.5);
  // on a phone the shadows are redrawn every other frame (15 times a second): the shadow pass draws
  // every caster near you a second time, and nobody can tell the difference
  if (isTouch) renderer.shadowMap.needsUpdate = (heat.shadowTick++ & 1) === 0;
  // (under the opening, nothing of the island shows: after the first frames, don't draw it)
  renderer.render(scene, camera);
  // once everything is built: lift every decal (window, light panel, sign, trim) off the surface
  // it sits on, so the two don't flicker (debug ?nofix leaves them, to inspect)
  // (a moment after the first picture, not before it: the first frame comes sooner)
  if (!settled) { settled = true; if (!(store.get('chick.debug', false) && new URLSearchParams(location.search).has('nofix'))) setTimeout(() => { const t0 = performance.now(); settler = settleLater(scene); (window as unknown as { __settleMs: number }).__settleMs = Math.round(performance.now() - t0); }, 200); }
  settler?.tick();
  if (!noBake) { baker.tick(performance.now() / 1000); baker.cull(camera.position, performance.now() / 1000); }
  camera.position.copy(saved); camera.lookAt(controls.target); // hand the orbit camera back untouched
  for (const o of cutAway) o.visible = true;
  cutAway.length = 0;
  requestAnimationFrame(frame);
}
// the shaders compile off the main thread where the browser can (so the page doesn't freeze before
// the first picture), then the first frame
void renderer.compileAsync(scene, camera).catch(() => {}).then(() => frame());

// test hook, only when localStorage has chick.debug = true
if (store.get('chick.debug', false)) {
  const chain = (o: THREE.Object3D) => { let s = '', q: THREE.Object3D | null = o; for (let i = 0; i < 6 && q && q !== scene; i++, q = q.parent) s += (q.name || q.type) + (q.visible ? '' : '(hidden)') + '<'; return s; };
  Object.assign(window, { __chick: { scene: () => scene, send: (m: never) => net?.send(m), swimS: () => swimS && { ...swimS, cp: mySwimCp, done: mySwimDone }, carShow: (id: string, x: number, z: number, ry: number) => { const c = carModel(id); c.position.set(x, 0, z); c.rotation.y = ry; scene.add(c); }, card: (name: string) => { const r = [...remotes.values()].find((x) => x.p.name === name); if (r) openPlayerCard(r.p.id); }, held: () => me?.item ?? null, drawn: () => { const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const by: Record<string, number> = {}; let total = 0; scene.traverseVisible((o) => { const m = o as THREE.Mesh; if (!(m.isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints || (o as THREE.Line).isLine)) return; if (!o.layers.test(camera.layers)) return; if (o.frustumCulled && m.geometry && !(o as THREE.Sprite).isSprite) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); const sp = m.geometry.boundingSphere!.clone().applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(sp)) return; } const n = Array.isArray(m.material) ? m.material.length : 1; total += n; let r: THREE.Object3D = o; while (r.parent && r.parent !== scene) r = r.parent; const k = (r.name || r.type) + (r.userData.dynamic ? '*' : '') + '@' + Math.round(r.position.x) + ',' + Math.round(r.position.z) + ':' + o.type; by[k] = (by[k] ?? 0) + n; }); return { total, top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 30) }; }, heavy: () => scene.children.map((c) => { let n = 0, v = 0; c.traverse((o) => { if ((o as THREE.Mesh).isMesh) { n++; let vis = true; for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) { vis = false; break; } if (vis) v++; } }); return { name: c.name || c.type, n, v, pos: c.position.toArray().map((x) => Math.round(x)), kids: c.children.length }; }).filter((e) => e.v > 0).sort((a, b) => b.v - a.v).slice(0, 30), geoStats: () => { const g = new Map<THREE.BufferGeometry, { n: number; v: number; t: string; p: string }>(); const tex = new Map<THREE.Texture, string>(); let meshes = 0, tris = 0; scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; meshes++; const geo = m.geometry; const v = geo.attributes.position?.count ?? 0; const e = g.get(geo) ?? { n: 0, v, t: geo.type, p: JSON.stringify((geo as unknown as { parameters?: unknown }).parameters ?? '').slice(0, 80) }; e.n++; g.set(geo, e); tris += (geo.index ? geo.index.count : v) / 3; for (const mt of ([] as THREE.Material[]).concat(m.material)) for (const val of Object.values(mt)) if ((val as THREE.Texture)?.isTexture) { const im = (val as THREE.Texture).image as { width?: number; height?: number } | undefined; tex.set(val as THREE.Texture, `${im?.width}x${im?.height}`); } }); const all = [...g.values()]; const byType: Record<string, [number, number]> = {}; for (const e of all) { const b = (byType[e.t] ??= [0, 0]); b[0] += e.n; b[1] += e.v * e.n; } return { meshes, tris: Math.round(tris), geos: g.size, verts: all.reduce((a, e) => a + e.v * e.n, 0), byType, top: Object.entries(all.reduce((acc, e) => { if (!e.p || e.p === '""') return acc; const k = e.t + ' ' + e.p; const b = (acc[k] ??= { n: 0, v: e.v, u: 0 }); b.n += e.n; b.u++; return acc; }, {} as Record<string, { n: number; v: number; u: number }>)).sort((a, b) => b[1].v * b[1].n - a[1].v * a[1].n).slice(0, 40), tex: tex.size, texPx: [...tex.values()].reduce((a, s) => { const [w, h] = s.split('x').map(Number); return a + (w * h || 0); }, 0), bigTex: [...tex.values()].filter((s) => { const [w, h] = s.split('x').map(Number); return w * h >= 512 * 512; }) }; }, trisBy: () => { const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const by: Record<string, [number, number]> = {}; scene.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !o.layers.test(camera.layers)) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (o.frustumCulled && !fr.intersectsSphere(m.geometry.boundingSphere!.clone().applyMatrix4(o.matrixWorld))) return; const g = m.geometry; const n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1); let r: THREE.Object3D = o; while (r.parent && r.parent !== scene) r = r.parent; const k = (r.name || r.type) + (r.userData.dynamic ? '*' : '') + '@' + Math.round(r.position.x) + ',' + Math.round(r.position.z) + ':' + (o.name || g.type); const b = (by[k] ??= [0, 0]); b[0] += n; b[1]++; }); return Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, 45).map(([k, v]) => `${Math.round(v[0])} ${v[1]} ${k}`); }, tops: () => scene.children.filter((o) => (o as THREE.Mesh).isMesh).map((o) => { const m = o as THREE.Mesh; const g = m.geometry; const n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * ((m as unknown as THREE.InstancedMesh).count ?? 1); if (!g.boundingSphere) g.computeBoundingSphere(); const mt = m.material as THREE.MeshLambertMaterial; return [n, `${Math.round(n)} ${g.type} ${o.name} ${mt.type} ${mt.color?.getHexString()} map=${!!mt.map} ${(mt.map?.image as HTMLImageElement | undefined)?.src?.split('/').pop() ?? ''} c=${g.boundingSphere!.center.toArray().map(Math.round)} r=${Math.round(g.boundingSphere!.radius)} inst=${(m as unknown as THREE.InstancedMesh).count ?? ''}`] as [number, string]; }).sort((a, b) => b[0] - a[0]).slice(0, 30).map((x) => x[1]), eatRow: (ids: string[], lefts: number[]) => { scene.getObjectByName('eatRow')?.removeFromParent(); const pl: [THREE.Object3D, string, number][] = []; const g = new THREE.Group(); g.name = 'eatRow'; ids.forEach((id, r) => lefts.forEach((l, c) => { const it = buildItem(id); it.scale.setScalar(2.2); it.position.set(c * 1.6, 0, -r * 1.6); g.add(it); pl.push([it, id, l]); })); g.position.set(PREVIEW_POS.x, 1.2, PREVIEW_POS.z); scene.add(g); g.updateMatrixWorld(true); for (const [it, id, l] of pl) { const p = eatPlan(it, id); setLeft(p, l); } return g.position.toArray(); }, marketShift: (sec: number) => { exShift = sec; }, raceAuto: (step: number) => { if (!me || !inMyCar() || !raceS?.start || raceNow() < raceS.start) return null; const n = trackNearest(me.x, me.z), p = trackAt(n.s + step); me.x = p.x; me.z = p.z; me.ry = p.ry; carV = 25; return { lap: myLap, done: myDone }; }, groupAt: (x: number, z: number) => { const out: Record<string, number> = {}; for (const r of scene.children) { if (Math.round(r.position.x) !== x || Math.round(r.position.z) !== z || (r as THREE.Mesh).isMesh) continue; r.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !o.layers.test(camera.layers)) return; const mt = ([] as THREE.Material[]).concat(m.material)[0] as THREE.MeshLambertMaterial; let path = ''; for (let q: THREE.Object3D | null = o.parent; q && q !== r; q = q.parent) path = (q.name || q.type) + (q.userData.dynamic ? '*' : '') + '/' + path; const k = `${r.name || r.type}${r.userData.dynamic ? '*' : ''} ${path} ${m.geometry.type} ${mt.type} ${mt.transparent ? 'T' : ''}${mt.map ? 'M' : ''} plain=${mt.userData.plain}`; out[k] = (out[k] ?? 0) + 1; }); } return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}\t${k}`); }, topDraw: () => { const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const by: Record<string, number> = {}; for (const o of scene.children) { const m = o as THREE.Mesh; if (!m.isMesh || !o.visible) continue; if (o.frustumCulled && m.geometry) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (!fr.intersectsSphere(m.geometry.boundingSphere!.clone().applyMatrix4(o.matrixWorld))) continue; } const mt = ([] as THREE.Material[]).concat(m.material)[0] as THREE.MeshLambertMaterial; const k = `${(m as unknown as THREE.InstancedMesh).isInstancedMesh ? 'I' : ''}${m.geometry.type} ${mt.type} ${mt.color?.getHexString?.() ?? ''} map=${!!mt.map} ${mt.transparent ? 'T' : ''} ${o.name}`; by[k] = (by[k] ?? 0) + 1; } return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => `${n}\t${k}`); }, furnRow: () => { scene.getObjectByName('furnRow')?.removeFromParent(); const g = new THREE.Group(); g.name = 'furnRow'; (Object.keys(FURNITURE) as FurnitureId[]).forEach((t, i) => { const o = buildFurniture(t); o.position.set((i % 6) * 2.8, 0, Math.floor(i / 6) * 3.2); g.add(o); }); g.position.set(-28, groundHeight(-28, 15), 15); scene.add(g); return g.position.toArray(); }, putState: () => ({ puts: [...puts.entries()].map(([id, p]) => ({ id, ...p.put })), item: me?.item ?? null, btn: $('btnPut').hidden ? null : $('btnPut').textContent, action: $('btnAction').textContent }), fxTest: () => { if (!me) return; juice.lifeK = 15; const p = me.chick.root.position, at = new THREE.Vector3(p.x + 1.2, 1.5, p.z); juice.spark(at, 1.6); juice.swing(me.chick.root, 1, 1.35, 1.05); juice.ring(new THREE.Vector3(p.x, 0.7, p.z), '#ffd447', 2.2); me.chick.flash(400); }, orderCards: (news: unknown[]) => (exchange as unknown as { showResults: (n: unknown[]) => void }).showResults(news), giveItem: (id: string) => { if (me) { me.item = id; me.chick.setItem(id); sips = 0; } }, useItem: () => useItem(), remoteHug: () => [...remotes.values()].map((r) => r.chick.hug.children.length), hugDbg: () => me && { hug: me.chick.hug.visible, kids: me.chick.hug.children.length, held: (me.chick as unknown as { held: THREE.Object3D }).held.visible, heldS: (me.chick as unknown as { held: THREE.Object3D }).held.scale.x, act: me.chick.activity }, catchNow: (id: string) => { const f = FISH.find((x) => x.id === id); if (f) fishing.onCatch(f, 30, true, false); }, farAll: (on: boolean) => baker.farAll(on), geoWho: () => { const root = (o: THREE.Object3D) => { let r = o; while (r.parent && r.parent !== scene) r = r.parent; return (r.name || r.type) + '@' + Math.round(r.position.x) + ',' + Math.round(r.position.z); }; const big: string[] = []; const tex: Record<string, number> = {}; const byRoot: Record<string, [number, number]> = {}; scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const v = m.geometry.attributes.position?.count ?? 0; const k = root(o); const b = (byRoot[k] ??= [0, 0]); b[0]++; b[1] += v; if (v > 30000) big.push(`${v} ${o.name || '-'} ${k} @${o.getWorldPosition(new THREE.Vector3()).toArray().map(Math.round)}`); for (const mt of ([] as THREE.Material[]).concat(m.material)) for (const val of Object.values(mt)) if ((val as THREE.Texture)?.isTexture) { const im = (val as THREE.Texture).image as { width?: number; height?: number; src?: string } | undefined; if ((im?.width ?? 0) * (im?.height ?? 0) >= 512 * 512) { const kk = `${im?.width}x${im?.height} ${im?.src ? im.src.split('/').pop() : 'canvas'} ${k}`; tex[kk] = (tex[kk] ?? 0) + 1; } } }); return { big, tex: Object.entries(tex).sort((a, b) => b[1] - a[1]).slice(0, 40), roots: Object.entries(byRoot).sort((a, b) => b[1][1] - a[1][1]).slice(0, 30) }; }, meshTotal: () => { let n = 0; scene.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) n++; }); return n; }, stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries }), where: (n: string) => scene.getObjectByName(n)?.getWorldPosition(new THREE.Vector3()).toArray(), tp: (x: number, z: number) => { if (me) { me.x = x; me.z = z; } }, guideAt: () => { const k = tutStep(); return k === null ? null : TUT[k].where(); }, eatShow: (ids: string[], left: number, cols = 6) => { scene.getObjectByName('eatShow')?.removeFromParent(); const g = new THREE.Group(); g.name = 'eatShow'; ids.forEach((id, i) => { const it = buildItem(id); const holder = new THREE.Group(); holder.add(it); const mk = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff0000' })); mk.position.copy(mouthPoint(id)); holder.add(mk); holder.scale.setScalar(2.2); holder.position.set((i % cols) * 1.6, 0.6, Math.floor(i / cols) * -2.2); g.add(holder); }); if (me) g.position.set(me.x, 30, me.z); scene.add(g); g.updateMatrixWorld(true); g.children.forEach((h, i) => { const it = h.children[0]; setLeft(eatPlan(it, ids[i]), left); }); return g.position.toArray(); }, flyHold: (s: number) => { flyFreeze = s; document.querySelectorAll('.flyover').forEach((e) => e.getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = s * 1000; })); }, solidAudit: (opt?: { minH?: number; maxFoot?: number }) => {
    // every thing standing on the ground that a chick could walk into: is there anything solid there?
    const minH = opt?.minH ?? 0.45, maxFoot = opt?.maxFoot ?? 6, out: { at: [number, number]; size: [number, number, number]; geo: string; col: string; path: string; n: number }[] = [];
    const box = new THREE.Box3(), m4 = new THREE.Matrix4(), chickRoots = new Set<THREE.Object3D>([...(me ? [me.chick.root] : []), ...[...remotes.values()].map((r) => r.chick.root), ...npcs.list.map((n) => n.chick.root)]);
    const skipUnder = (o: THREE.Object3D) => { for (let q: THREE.Object3D | null = o; q; q = q.parent) { if (chickRoots.has(q) || q.name === 'swimRace' && false) return true; if (q.userData.noAudit) return true; } return false; };
    const test = (x: number, z: number) => { const c = collide(x, z); return Math.hypot(c.x - x, c.z - z) > 0.01; }; // (pushed: something solid is there)
    const seen = new Map<string, (typeof out)[number]>();
    const consider = (b: THREE.Box3, o: THREE.Object3D, mat: THREE.Material) => {
      const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, sx = b.max.x - b.min.x, sz = b.max.z - b.min.z, g = groundHeight(cx, cz);
      if (Math.max(sx, sz) > maxFoot || b.max.y - Math.max(b.min.y, g) < minH || b.min.y > g + 0.35 || b.max.y < g + 0.5) return;
      if (Math.max(sx, sz) < 0.06) return; // (a wire, a blade)
      if ((mat as THREE.MeshBasicMaterial).transparent || mat.depthWrite === false) return;
      const inRoom = roomAt(cx, cz); if (!inRoom && Math.hypot(cx, cz) > WALK_RADIUS + 1 && !onDock(cx, cz) && !onJetty(cx, cz) && !onVillage(cx, cz) && !onCircuit(cx, cz)) return;
      // samples: the middle, and along its long side for a long thin thing
      const pts: [number, number][] = [[cx, cz]]; if (sx > 1.2) pts.push([b.min.x + 0.3, cz], [b.max.x - 0.3, cz]); if (sz > 1.2) pts.push([cx, b.min.z + 0.3], [cx, b.max.z - 0.3]);
      const free = pts.filter(([x, z]) => !test(x, z)); if (!free.length) return;
      let path = ''; for (let q: THREE.Object3D | null = o, i = 0; q && i < 4; q = q.parent, i++) path = (q.name || q.type) + (path ? '<' + path : '');
      const k = `${Math.round(cx * 2) / 2},${Math.round(cz * 2) / 2}`, col = ((mat as THREE.MeshLambertMaterial).color?.getHexString?.() ?? '');
      const e = seen.get(k); if (e) { e.n++; return; }
      const rec = { at: [+cx.toFixed(1), +cz.toFixed(1)] as [number, number], size: [+sx.toFixed(2), +(b.max.y - b.min.y).toFixed(2), +sz.toFixed(2)] as [number, number, number], geo: ((o as THREE.Mesh).geometry?.type ?? ''), col, path, n: 1 };
      seen.set(k, rec); out.push(rec);
    };
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry || skipUnder(o)) return;
      // (hidden: skipped, unless it's an original kept on layer 31 for a merged mesh)
      let vis = true; for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) { vis = false; break; } if (!vis) return;
      if (o.layers.mask !== 0x80000000 && ([] as THREE.Material[]).concat(m.material).some(() => false)) return;
      if (o.layers.mask !== 0x80000000 && o.userData.merged) return; // (a merged mesh: its originals are looked at instead)
      const mat = ([] as THREE.Material[]).concat(m.material)[0]; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const im = m as unknown as THREE.InstancedMesh;
      if (im.isInstancedMesh) { for (let i = 0; i < Math.min(im.count, 4000); i++) { im.getMatrixAt(i, m4); box.copy(m.geometry.boundingBox!).applyMatrix4(m4.premultiply(o.matrixWorld)); consider(box, o, mat); } return; }
      box.copy(m.geometry.boundingBox!).applyMatrix4(o.matrixWorld); consider(box, o, mat);
    });
    return out.sort((a, b) => b.size[1] - a.size[1]);
  }, eatAudit: () => Object.entries(ITEMS).filter(([, d]) => d.kind !== 'keep').map(([id, d]) => { const it = buildItem(id); const p = eatPlan(it, id); return [id, d.kind, d.label, p.liquids.length, p.pieces.length, p.bite ? 1 : 0]; }), autoSwim: (m: typeof autoSwim) => { autoSwim = m; }, swimStroke: () => ({ m: stroke.m, stam: stroke.stam, combo: stroke.combo, best: stroke.best, perfects: stroke.perfects, spd: stroke.speed(), on: strokeOn() }), action: primaryAction, homeTest: (f: Placed[]) => village.setHome(f, '測試的家'), uses: () => village.homeUses(), errand: () => errands.job, traffic: () => traffic.cars.map((c) => { let n = 0; c.g.traverse((q) => { if ((q as THREE.Mesh).isMesh && q.visible && q.layers.mask !== 0x80000000) n++; }); return { x: +c.x.toFixed(1), z: +c.z.toFixed(1), v: +c.v.toFixed(1), vis: c.g.visible, draws: n }; }), trafficHide: (h: boolean) => { trafficOff = h; }, routeAudit: () => { const out: string[] = []; for (let s = 0; s < traffic.L; s += 0.75) { const p = traffic.at(s); for (const side of [-1, 0, 1]) { const x = p.x + Math.cos(p.ry) * side * -1.1, z = p.z + Math.sin(p.ry) * side * 1.1; for (const o of [...OBSTACLES, ...world.colliders.circles]) if (Math.hypot(o.x - x, o.z - z) < o.r + 0.05) out.push(`s${s.toFixed(1)} circle ${o.x.toFixed(1)},${o.z.toFixed(1)} r${o.r}`); for (const sg of world.colliders.segs) { const vx = sg.bx - sg.ax, vz = sg.bz - sg.az, l2 = vx * vx + vz * vz, k = l2 ? Math.max(0, Math.min(1, ((x - sg.ax) * vx + (z - sg.az) * vz) / l2)) : 0; if (Math.hypot(sg.ax + vx * k - x, sg.az + vz * k - z) < sg.r + 0.05) out.push(`s${s.toFixed(1)} seg ${sg.ax.toFixed(1)},${sg.az.toFixed(1)}`); } } } return [...new Set(out)]; }, cars: () => carBodies(), rpos: () => [...remotes.values()].map((r) => [r.p.name, +r.tx.toFixed(2), +r.tz.toFixed(2), r.p.a, r.p.spot]), driveSim: (x: number, y: number, run: boolean, sec: number, at?: [number, number, number]) => { if (!inTownCar()) return null; if (at) { me!.x = at[0]; me!.z = at[1]; me!.ry = at[2]; carV = 0; } simMv = { x, y, run }; let hits = 0; for (let k = 0; k < sec * 30; k++) { const v0 = carV; driveTown(1 / 30); if (Math.abs(carV) < Math.abs(v0) * 0.6) hits++; } simMv = null; return { x: +me!.x.toFixed(2), z: +me!.z.toFixed(2), ry: +me!.ry.toFixed(2), v: +carV.toFixed(1), hits }; }, slide: () => ({ slideT, slideSea, wade: wade && wade.t }),
    // debug: every solid-looking thing at body height you could walk into, and whether it keeps you out
    walk: (x0: number, z0: number, x1: number, z1: number) => { let x = x0, z = z0; for (let k = 0; k < 400; k++) { const dx = x1 - x, dz = z1 - z, d = Math.hypot(dx, dz); if (d < 0.05) break; const st = Math.min(0.1, d); const c = collide(x + (dx / d) * st, z + (dz / d) * st); if (Math.hypot(c.x - x, c.z - z) < 0.005) break; x = c.x; z = c.z; } return { x, z, reached: Math.hypot(x - x1, z - z1) < 0.3 }; },
    // debug: pairs of flat faces lying in the same plane, facing the same way and overlapping, in
    // different colours: the two fight for the same pixels and flicker as the camera moves
    near: (x: number, z: number) => { const out: unknown[] = [], wp = new THREE.Vector3(); scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.getWorldPosition(wp); if (Math.hypot(wp.x - x, wp.z - z) < 0.8 && wp.y < 1) out.push({ y: +wp.y.toFixed(3), geo: m.geometry.type, p: JSON.stringify((m.geometry as THREE.BoxGeometry).parameters ?? {}).slice(0, 80), path: chain(m) }); }); return out; },
    flicker: () => findFights(scene).map((f) => ({ at: f.at, a: `${f.a.geometry.type} ${f.colA}`, b: `${f.b.geometry.type} ${f.colB}`, area: f.area, n: [f.n.x, f.n.y, f.n.z].map((v) => +v.toFixed(2)).join(','), pa: chain(f.a), pb: chain(f.b) })),
    npcAt: () => npcs.circles(),
    wear: (w: string | null) => me?.chick.setWear(w),
    swim: () => me && { swimming: me.chick.swimming, inSea: inSea && { depth: +inSea.depth.toFixed(2), swim: inSea.swim } },
    clovers: () => clovers?.today(),
    audit: (cx = 0, cz = 0, R = 400) => {
      const out: { at: string; size: string; path: string }[] = [], bb = new THREE.Box3(), seen = new Set<string>();
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        for (let q: THREE.Object3D | null = m; q; q = q.parent) { if (!q.visible || q.userData.dynamic) return; }
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material & { opacity?: number };
        if (mat.transparent && (mat.opacity ?? 1) < 0.6) return;
        bb.setFromObject(m);
        const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z, h = bb.max.y - bb.min.y;
        if (bb.min.y > 1.3 || bb.max.y < 0.3 || h < 0.25 || Math.max(w, d) < 0.15 || Math.max(w, d) > 14) return;
        const x = (bb.min.x + bb.max.x) / 2, z = (bb.min.z + bb.max.z) / 2;
        if (Math.hypot(x - cx, z - cz) > R) return;
        // walk in from each side, a short step at a time, as a player would: flagged if you get inside it
        // (inside its own box, in its own frame: a turned board's world box is mostly empty air)
        m.geometry.computeBoundingBox(); const lb = m.geometry.boundingBox!, inv = m.matrixWorld.clone().invert(), lp = new THREE.Vector3(), cy = (bb.min.y + bb.max.y) / 2;
        const sc = new THREE.Vector3(); m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
        const inside = (px: number, pz: number) => { lp.set(px, cy, pz).applyMatrix4(inv); return [0, 1, 2].every((ax) => { const lo = lb.min.getComponent(ax), hi = lb.max.getComponent(ax), sz = (hi - lo) * Math.abs(sc.getComponent(ax)), cut = sz < 0.6 ? 0 : Math.min(0.3, sz * 0.3) / Math.abs(sc.getComponent(ax)), v = lp.getComponent(ax); return v > lo + cut && v < hi - cut; }); };
        const sides = [[bb.min.x - 1.2, z], [bb.max.x + 1.2, z], [x, bb.min.z - 1.2], [x, bb.max.z + 1.2]];
        const getsIn = sides.some(([sx, sz]) => {
          let px = sx, pz = sz; const c0 = collide(px, pz); if (Math.hypot(c0.x - px, c0.z - pz) > 0.01) return false; // that side is up against something else
          for (let k = 0; k < 500; k++) { const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz); if (l < 0.1) break; const c = collide(px + (dx / l) * 0.04, pz + (dz / l) * 0.04); if (Math.hypot(c.x - px, c.z - pz) < 0.01) break; px = c.x; pz = c.z; if (inside(px, pz)) return true; }
          return false;
        });
        if (!getsIn) return;
        const key = `${Math.round(x)},${Math.round(z)}`; if (seen.has(key)) return; seen.add(key);
        let path = ''; for (let q: THREE.Object3D | null = m, k = 0; q && k < 4; q = q.parent, k++) path += (q.name || q.type) + '<';
        out.push({ at: key, size: `${w.toFixed(1)}x${d.toFixed(1)}x${h.toFixed(1)}@${bb.min.y.toFixed(1)}`, path: `${m.geometry.type} ${JSON.stringify((m.geometry as THREE.BoxGeometry).parameters ?? {}).slice(0, 60)} ${(mat as THREE.MeshBasicMaterial).color?.getHexString?.() ?? ''}` });
      });
      return out;
    }, now: () => sharedNow(), rig: () => me && ({ root: me.chick.root.position.y, rig: (me.chick as unknown as { rig: THREE.Object3D }).rig.position.y, ins: (me.chick as unknown as { instrument: string }).instrument, act: me.chick.activity }), face: (ry: number) => (camTurn = { ry, t: 3 }), look: (v: number[] | null) => { debugLook = v; }, cam: (dx: number, dy: number, dz: number) => { camTurn = null; camera.position.copy(controls.target).add(new THREE.Vector3(dx, dy, dz)); }, pos: () => me && { x: me.x, z: me.z, ry: me.ry, y: me.chick.root.position.y, spot: me.spot }, previewItem: (id: string) => preview?.setItem(id), previewSip: () => preview?.playEmote('sip'), previewEmote: (e: string) => preview?.playEmote(e), previewRot: (ry: number) => { previewRy = ry; }, vb: (id = 'volley') => courts.get(id)?.state, pickAt: (px: number, py: number) => { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(px * 2 - 1, -(py * 2 - 1)), camera); return rc.intersectObjects(scene.children, true).slice(0, 4).map((h) => { const m = h.object as THREE.Mesh; const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshBasicMaterial; let o: THREE.Object3D | null = m, path = ''; for (let i = 0; i < 4 && o; i++, o = o.parent) path += (o.name || o.type) + '<'; return { d: +h.distance.toFixed(2), type: m.type, geo: (m.geometry as THREE.BufferGeometry)?.type, params: JSON.stringify((m.geometry as THREE.BoxGeometry)?.parameters ?? {}).slice(0, 120), color: mat?.color?.getHexString?.(), side: mat?.side, visible: m.visible, pos: m.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(1)), path }; }); }, camDbg: () => { const dir = camera.position.clone().sub(controls.target), dist = dir.length(); dir.normalize(); camRay.set(controls.target, dir); camRay.far = dist; const h = camRay.intersectObjects(cameraBlockers, false)[0]; const wp = h ? h.object.getWorldPosition(new THREE.Vector3()) : null; return { t: controls.target.toArray(), c: camera.position.toArray(), dist, hit: h && { d: h.distance, p: h.point.toArray(), obj: wp?.toArray(), geo: (h.object as THREE.Mesh).geometry.type, params: ((h.object as THREE.Mesh).geometry as THREE.BoxGeometry).parameters } }; }, rh: () => ({ rolls: rhythm.rolls(), start: rhythm.start, song: rhythm.song?.id ?? null, score: rhythm.score, combo: rhythm.combo, maxCombo: rhythm.maxCombo, missed: rhythm.missed() }), colAt: (x: number, z: number, r = 2) => ({ circles: [...OBSTACLES, ...world.colliders.circles].filter((o) => Math.hypot(o.x - x, o.z - z) < r + o.r), segs: world.colliders.segs.filter((sg) => { const vx = sg.bx - sg.ax, vz = sg.bz - sg.az, l2 = vx * vx + vz * vz, k = l2 ? Math.max(0, Math.min(1, ((x - sg.ax) * vx + (z - sg.az) * vz) / l2)) : 0; return Math.hypot(sg.ax + vx * k - x, sg.az + vz * k - z) < r + sg.r; }) }), lineup: (wear: string | null, cols = 9) => { scene.getObjectByName('lineup')?.removeFromParent(); const g = new THREE.Group(); g.name = 'lineup'; const list: Chick[] = []; let i = 0; for (const style of STYLES) for (const sp of SPECIES) { const c = new Chick({ species: sp, style, color: SPECIES_COLORS[sp]?.[0]?.[0] ?? "#ffe066", acc: 'none', name: `${sp}/${style}` }); c.setWear(wear); c.root.position.set((i % cols) * 2.4, 0, Math.floor(i / cols) * 7); g.add(c.root); list.push(c); i++; } if (me) g.position.set(me.x - 9.6, 0, me.z + 3); scene.add(g); for (const c of list) c.update(0.016, 0, fx, new THREE.Vector3(0, 0, 1)); g.updateMatrixWorld(true); return { at: g.position.toArray(), sizes: list.map((c) => { const bx = new THREE.Box3(); c.root.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry) { (o as THREE.Mesh).geometry.computeBoundingBox(); bx.union((o as THREE.Mesh).geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld)); } }); const w = c.root.getWorldPosition(new THREE.Vector3()); return [(c as unknown as { opts?: { name: string } }).opts?.name ?? '', +(Math.max(w.x - bx.min.x, bx.max.x - w.x)).toFixed(2), +(Math.max(w.z - bx.min.z, bx.max.z - w.z)).toFixed(2), +(bx.max.y - bx.min.y).toFixed(2)]; }) }; }, bigItem: (id: string, ry = 0, rx = 0) => { scene.getObjectByName('bigItem')?.removeFromParent(); const it = buildItem(id); it.name = 'bigItem'; it.scale.setScalar(3); it.rotation.set(rx, ry, 0); it.position.set(PREVIEW_POS.x + 2.2, 1.4, PREVIEW_POS.z + 0.5); scene.add(it); } } });
}
