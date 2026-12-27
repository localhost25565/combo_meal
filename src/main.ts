import { isSilenced, play, playMusic, playNamed, setVolumes, toggleMute, unlockAudio, unlockAudioIfAllowed } from "./audio.ts";
import { fighterById, fighters } from "./data/fighters.ts";
import { finisherCalls, foodHits, sounds } from "./data/sounds.ts";
import { skinFor } from "./data/skins.ts";
import { themes } from "./data/themes.ts";
import { type Brain, createBrain, think } from "./game/ai.ts";
import { kits } from "./game/moves.ts";
import { FPS, createMatch, matchWinner, noInput, step } from "./game/sim.ts";
import { type Training, chooseDrill, createTraining, createTrainingMatch, nextDummy, resetTraining, stepTraining, swapFlavors } from "./game/training.ts";
import type { GameEvent, Input, Match, Side } from "./game/types.ts";
import { deviceNow, isTyping, readInput, rumble, setFighting } from "./input.ts";
import { emblemSvg } from "./logo.ts";
import { Meter, describeSpeed } from "./meter.ts";
import { type News, Online } from "./net/client.ts";
import { type Keys, noKeys, press, takeInput } from "./net/held.ts";
import { describeCrowd } from "./net/presence.ts";
import { Predictor } from "./net/predict.ts";
import { cleanName } from "./net/protocol.ts";
import { Crowd } from "./net/visitor.ts";
import { LEAVE, PRESS, type PadCode, trainingButtons } from "./pads.ts";
import { type Shortcut, shortcutKeys } from "./prompts.ts";
import { botLevels, isBound, isCalm, saveSettings, settings } from "./settings.ts";
import { Alerts, soundsFor } from "./sounds.ts";
import { type Screen, UI } from "./ui.ts";
import { type Beat, Fatality, beatSounds } from "./view/fatality.ts";
import { cuesBetween } from "./view/intros.ts";
import { portraits } from "./view/portraits.ts";
import { View } from "./view/view.ts";

const IDLE_SECONDS_BEFORE_DEMO = 45;
/** Seconds from the K.O. that wins a match to the scene that shows it off. */
const FATALITY_IN = 0.9;
/** People are often still mashing when that scene starts, so it cannot be skipped straight away. */
const SKIP_AFTER = 1.6;
/** Seconds for mashing to stop after a fight, before the buttons on the receipt can be pressed. */
const MASHING = 1.4;

document.querySelector<HTMLLinkElement>("link[rel=icon]")!.href = `data:image/svg+xml,${encodeURIComponent(emblemSvg)}`;

type Mode = "bot" | "online" | "demo" | "training";

const saved = { name: localStorage.getItem("name") ?? "", cursor: Number(localStorage.getItem("fighter")) || 0 };
let playerName = saved.name;
let cursor = Math.min(fighters.length - 1, Math.max(0, saved.cursor));

const view = new View(document.querySelector<HTMLCanvasElement>("#stage")!);
// The dish lands a moment after the loser does, and only the view knows when.
view.onDish = () => playNamed("dish");
const online = new Online(receive);
const ui = new UI(document.querySelector<HTMLElement>("#ui")!, portraits(), playerName, {
  pick,
  find: () => enter({ t: "find" }),
  create: () => enter({ t: "create" }),
  join: (code) => enter({ t: "join", code }),
  bot: () => {
    online.close();
    startLocal("bot");
  },
  train: () => startTraining(),
  drill: (index) => coach((t) => chooseDrill(t, index)),
  dummy: () => shortcuts.dummy(),
  recentre: () => shortcuts.middle(),
  flavor: () => shortcuts.flavor(),
  cancel: () => openMenu(),
  skipInvite: () => {
    closeInvite();
    openMenu();
  },
  mute: () => ui.setMuted(toggleMute()),
  settings: () => {
    // Settings that open over a match being looked for would lose track of it.
    if (connecting || screen !== "menu") return;
    ui.showSettings();
    go("settings");
  },
  changed: () => {
    saveSettings();
    applySettings();
    playNamed("move");
  },
  rematch,
  rename: (name) => {
    playerName = name;
    localStorage.setItem("name", name);
  },
});

let screen: Screen = "menu";
let mode: Mode = "bot";
let match: Match | null = null;
let training: Training | null = null;
/** The scene that ends a match, while it is on, and how long until it starts. */
let film: Fatality | null = null;
let filmIn = 0;
let filmed = false;
let viewer: Side = 0;
let names: [string, string] = ["", ""];
let brains: [Brain, Brain] = [createBrain(), createBrain()];
let last: Input = noInput;
/** Your input on its way to a fight in this browser, so that no press falls between two of its steps. */
let hands: Keys = noKeys();
/** Online, works out what to show between the server's updates. */
let predictor: Predictor | null = null;
let carry = 0;
let idle = 0;
let slow = 0;
/** The last frame of the entrances whose sounds have played. */
let entered = -1;
const alerts = new Alerts();
const meter = new Meter();
const crowd = new Crowd((online) => ui.setCrowd(describeCrowd(online)));
let resultsIn = 0;
let resultsAge = 0;
/** An online match that is waiting for somebody's connection, and what to say about it. `left` counts down the seconds. */
let pause: { title: string; note?: string; left?: number } | null = null;
/** How things stand with a rematch. News can arrive before the receipt has printed. */
type Standing = { /** Why there cannot be one any more. */ off: string; lost: boolean; away: boolean; asked: boolean; wanted: boolean };
const noNews = (): Standing => ({ off: "", lost: false, away: false, asked: false, wanted: false });
let standing = noNews();
let connecting = false;
/** The code from a friend's link. The menu asks for a name and fighter before joining with it. */
let invite = new URLSearchParams(location.search).get("code")?.trim() || null;

function applySettings(): void {
  setVolumes(settings.sound, settings.music);
  view.setCalm(isCalm());
  ui.showSpeed(settings.speed);
  document.querySelector<HTMLElement>("#ui")!.dataset.calm = String(isCalm());
}

function go(next: Screen): void {
  screen = next;
  idle = 0;
  connecting = false;
  setFighting(next === "fight" && mode !== "demo");
}

function openMenu(notice = ""): void {
  online.close();
  match = predictor = null;
  view.setCovered(0);
  training = null;
  clearFilm();
  setPause(null);
  resultsIn = 0;
  view.setViewer(0);
  view.setFighter(0, fighters[cursor]!.id);
  view.setFighter(1, null);
  ui.drawMenu(cursor);
  ui.setInvite(invite);
  ui.setNotice(notice);
  ui.show("menu");
  go("menu");
}

function pick(index: number): void {
  cursor = (index + fighters.length) % fighters.length;
  localStorage.setItem("fighter", String(cursor));
  view.setFighter(0, fighters[cursor]!.id);
  ui.drawMenu(cursor);
  playNamed("move");
}

type Request = { t: "find" } | { t: "create" } | { t: "join"; code: string };

/** The code stays in the address until it is used, so refreshing the page keeps the invite. */
function closeInvite(): void {
  if (!invite) return;
  invite = null;
  history.replaceState(null, "", "/");
}

function enter(request: Request): void {
  // A second press would hang up on the match the first one is joining.
  if (connecting || screen !== "menu") return;
  connecting = true;
  ui.setNotice("Connecting...");
  playNamed("pick");
  online.enter({ ...request, name: cleanName(playerName), fighter: fighters[cursor]!.id });
}

function receive(message: News): void {
  switch (message.t) {
    case "waiting":
      ui.showWaiting(message.code);
      go("waiting");
      break;
    case "start": {
      closeInvite();
      const [a, b] = message.fighters;
      begin("online", createMatch(fighterById(a), fighterById(b)), message.names, message.side);
      break;
    }
    case "state":
      if (!match || !predictor) return;
      predictor.receive(message);
      predictor.tell(match);
      // The server knows nothing of the dish.
      if (filmed && !film) serveLoser(match);
      message.events.forEach(react);
      break;
    case "over":
      setPause(null);
      if (screen !== "results") resultsIn = 1.6;
      break;
    case "rematchWanted":
      tell({ wanted: true });
      break;
    case "lost":
      if (matchOver()) tell({ lost: true });
      else setPause({ title: "Connection lost", note: "Getting you back in" });
      break;
    case "resumed":
      tell({ lost: false, away: false });
      break;
    case "paused":
      if (matchOver()) tell({ away: true });
      else setPause({ title: `${rival()} lost connection`, left: message.seconds });
      break;
    case "ready":
      tell({ away: false });
      if (!matchOver()) setPause({ title: "Get ready" });
      break;
    case "go":
      predictor?.letGo();
      setPause(null);
      break;
    case "left":
      if (matchOver()) tell({ off: `${rival()} has left` });
      else openMenu(`${rival()} left the match.`);
      break;
    case "error":
      if (!message.dropped) closeInvite();
      if (matchOver()) tell({ off: standing.off || "The connection dropped" });
      else openMenu(message.message);
      break;
  }
}

/** The result is in, so the receipt still gets shown whatever happens to the connection. */
function matchOver(): boolean {
  return screen === "results" || resultsIn > 0;
}

function tell(change: Partial<Standing>): void {
  Object.assign(standing, change);
  if (screen === "results") drawStanding();
}

function drawStanding(): void {
  const { off, lost, away, asked, wanted } = standing;
  const text = off || (lost ? "Connection lost. Reconnecting" : away ? `${rival()} lost connection. Waiting for them` : asked ? `Waiting for ${rival()}` : wanted ? `${rival()} wants a rematch` : "");
  ui.setRematch(text, !off && !lost && !asked);
}

function setPause(next: typeof pause): void {
  pause = next;
  drawPause(0);
}

function drawPause(dt: number): void {
  if (!pause) return ui.setPause("", "");
  if (pause.left === undefined) return ui.setPause(pause.title, pause.note ?? "");
  pause.left -= dt;
  const seconds = Math.max(1, Math.ceil(pause.left));
  ui.setPause(pause.title, `Waiting ${seconds} more ${seconds === 1 ? "second" : "seconds"}`);
}

function rival(): string {
  return names[viewer === 0 ? 1 : 0] || "Your opponent";
}

function begin(next: Mode, fresh: Match, who: [string, string], side: Side): void {
  mode = next;
  match = fresh;
  names = who;
  viewer = side;
  standing = noNews();
  setPause(null);
  predictor = next === "online" ? new Predictor(fresh, side) : null;
  hands = noKeys();
  carry = slow = resultsIn = 0;
  entered = -1;
  alerts.clear();
  clearFilm();
  view.setViewer(side);
  dress(fresh);
  ui.startMatch(fresh, who, side, next === "demo", next === "training");
  go("fight");
  view.setCovered(0);
}

/** Shows both fighters in the flavors they are wearing. */
function dress(m: Match): void {
  for (const f of m.fighters) view.setFighter(f.side, f.spec.id, skinFor(m, f.side));
}

function startLocal(next: "bot" | "demo"): void {
  const random = () => Math.floor(Math.random() * fighters.length);
  const mine = next === "demo" ? random() : cursor;
  // The practice bot may pick your fighter, in its second flavor. The demo always shows two different ones.
  const theirs = next === "bot" ? random() : (mine + 1 + Math.floor(Math.random() * (fighters.length - 1))) % fighters.length;
  const fresh = createMatch(fighters[mine]!, fighters[theirs]!);
  brains = [createBrain(), next === "bot" ? createBrain(botLevels[settings.bot], true) : createBrain()];
  begin(next, fresh, next === "demo" ? ["Bot", "Bot"] : [cleanName(playerName), "Bot"], 0);
  fresh.events.forEach(react);
  fresh.events = [];
}

function startTraining(): void {
  online.close();
  const mine = fighters[cursor]!;
  training = createTraining(mine);
  // The dummy is the same fighter in the flavor you are not wearing.
  begin("training", createTrainingMatch(mine, mine), [cleanName(playerName), "Dummy"], 0);
  ui.drawTraining(training);
}

/** Changes something about training while it is running. */
function coach(change: (t: Training, m: Match) => void): void {
  if (mode !== "training" || screen !== "fight" || !training || !match) return;
  change(training, match);
  ui.drawTraining(training);
  playNamed("move");
}

/** What the keys and buttons for training do. */
const shortcuts: Record<Shortcut, () => void> = {
  previous: () => coach((t) => chooseDrill(t, t.current - 1)),
  next: () => coach((t) => chooseDrill(t, t.current + 1)),
  dummy: () => coach(nextDummy),
  middle: () => coach(resetTraining),
  flavor: () => coach(switchFlavor),
};
const isShortcut = Object.keys(shortcuts) as Shortcut[];

function switchFlavor(_: Training, m: Match): void {
  swapFlavors(m);
  dress(m);
  ui.drawFlavors(m);
}

function rematch(): void {
  if (mode !== "online") return startLocal("bot");
  online.rematch();
  tell({ asked: true });
}

function clearFilm(): void {
  film = null;
  filmIn = 0;
  filmed = false;
  ui.setFilm(false);
}

/** Leaves the loser of the match in the winner's dish. */
function serveLoser(m: Match): void {
  const winner = matchWinner(m);
  if (winner != null) m.fighters[winner === 0 ? 1 : 0].servedBy = m.fighters[winner].spec.id;
}

/** Back to the ring, with the loser still in their dish, for the receipt. */
function endFilm(): void {
  if (!film || !match) return;
  if (!film.titled) playNamed("win");
  // Online, the server has been doing this meanwhile.
  while (mode !== "online" && match.phase === "roundEnd") step(match, [noInput, noInput]);
  serveLoser(match);
  film = null;
  ui.setFilm(false);
  if (mode !== "online" || resultsIn > 0) resultsIn = 0.4;
}

/** What a beat of the scene sounds like. */
function soundBeat(m: Match, { winner, loser }: Fatality, beat: Beat): void {
  const name = beatSounds[beat];
  if (name) play({ layers: sounds[name], pan: 0, pitch: 1, gain: 1, hush: beat === "title" ? 1.6 : 0.9 });
  const middle = { pan: 0, pitch: 1, gain: 1 };
  if (beat === "wind") play({ ...middle, layers: finisherCalls[m.fighters[winner].spec.id], hush: 0.9 });
  if (beat === "hit" || beat === "land") play({ ...middle, layers: foodHits[m.fighters[loser].spec.id], pitch: 0.8 });
}

/** Everyone's browser plays the scene for itself. */
function updateFilm(dt: number, now: Input): void {
  if (!film || !match) return;
  for (const moment of film.advance(dt)) {
    if ("cue" in moment) {
      view.reactCue(match, film, moment.cue);
      if (moment.cue.sound) playNamed(moment.cue.sound);
    } else {
      view.reactFilm(match, film, moment.beat);
      soundBeat(match, film, moment.beat);
    }
  }
  const canSkip = film.age > SKIP_AFTER;
  ui.drawFilm(film.word, film.lines, canSkip);
  const pressed = (now.punch && !last.punch) || (now.kick && !last.kick);
  if (film.done || (pressed && canSkip)) endFilm();
}

function react(e: GameEvent): void {
  if (!match) return;
  // Online, the fight behind the scene is still winding down.
  if (film) return;
  view.react(match, e);
  soundsFor(match, e, viewer).forEach(play);
  switch (e.type) {
    case "round": ui.announce(`Round ${e.round}`, 0.95, e.round === 1); break;
    case "fight": ui.announce("Fight!", 0.7); break;
    case "hit": {
      const attacker = match.fighters[e.side === 0 ? 1 : 0];
      const kit = kits[attacker.spec.id];
      const whole = e.heavy && e.combo >= kit.combo.length && attacker.move === `p${kit.combo.length - 1}`;
      ui.combo(attacker.side, e.combo, whole ? kit.comboName : null);
      ui.hurt(e.side, e.heavy);
      // Harder for whoever takes it than for whoever lands it.
      if (e.heavy && mode !== "demo") rumble(e.side === viewer ? 0.7 : 0.35);
      if (whole) playNamed("combo");
      break;
    }
    case "parry": ui.announce("Parry!", 0.45); break;
    case "throwBreak": ui.announce("Broke free!", 0.5); break;
    case "finisher": ui.announce(`${match.fighters[e.side].spec.finisherName}!`, 0.8); break;
    case "guardbreak": ui.announce("Guard broken!", 0.8); break;
    case "ko":
      if (mode !== "online") slow = 0.75;
      ui.announce(e.served ? "Served!" : e.perfect ? "Not a crumb!" : "K.O.!", 1.8);
      break;
    case "timeup": ui.announce("Time's up!", 1.6); break;
    case "roundEnd":
      if (settings.foodality && e.winner !== null && match.fighters[e.winner === 0 ? 1 : 0].hp <= 0 && matchWinner(match) === e.winner) filmIn = FATALITY_IN;
      break;
    case "matchEnd":
      if (!filmed) playNamed("win");
      if (mode !== "online") resultsIn = mode === "demo" ? 2.5 : 1.6;
      break;
  }
}

function walkMenu(now: Input): void {
  if (now.y !== 0 && now.y !== last.y) ui.moveFocus(-now.y);
}

function updateMenu(dt: number, now: Input): void {
  idle += dt;
  if (now.x !== 0 && now.x !== last.x) pick(cursor + now.x);
  walkMenu(now);
  if (idle > IDLE_SECONDS_BEFORE_DEMO && !invite) startLocal("demo");
}

/** Seconds before a held stick moves a slider again, at first and then for each step. */
const REPEAT = { first: 0.4, then: 0.08 };
let nudgeIn = 0;

/** `x` is what controllers say, as the browser already lets the arrow keys move sliders. */
function updateSettings(dt: number, now: Input, x: number): void {
  walkMenu(now);
  if (x === 0) nudgeIn = 0;
  else if (nudgeIn === 0) {
    ui.nudge(x);
    nudgeIn = REPEAT.first;
  } else if ((nudgeIn -= dt) <= 0) {
    ui.nudge(x);
    nudgeIn = REPEAT.then;
  }
}

/** Your fighter acts on the same keys that the server is told of, without waiting for its answer. */
function tellServer(input: Input): void {
  const seq = online.input(input);
  if (seq !== null) predictor?.press(input, seq);
}

function updateFight(dt: number, now: Input): void {
  if (!match) return;
  if (film) return updateFilm(dt, now);
  if (filmIn > 0 && (filmIn -= dt) <= 0 && matchWinner(match) != null) {
    film = new Fatality(match, matchWinner(match)!, view.calm);
    filmed = true;
    ui.setFilm(true);
    return updateFilm(0, now);
  }
  if (predictor) {
    if (pause) drawPause(dt);
    // Player two sees the ring from the other side, so their left and right are swapped.
    else tellServer(viewer === 0 ? now : { ...now, x: -now.x });
    carry = pause || resultsIn ? 0 : carry + dt;
    for (; carry >= 1 / FPS; carry -= 1 / FPS) predictor.step();
    predictor.draw(match);
    // The server knows nothing of the dish.
    if (filmed) serveLoser(match);
  } else {
    slow = Math.max(0, slow - dt);
    carry = Math.min(carry + dt * (slow > 0 ? 0.35 : 1), 5 / FPS);
    press(hands, now, 0);
    while (carry >= 1 / FPS) {
      carry -= 1 / FPS;
      const mine = takeInput(hands);
      if (training) {
        const landed = stepTraining(training, match, mine, Math.random);
        match.events.forEach(react);
        if (landed) {
          playNamed("pick");
          ui.announce(training.done.size === training.drills.length ? "All landed!" : "Nice!", 0.8);
        }
        continue;
      }
      const one = mode === "demo" ? think(match, 0, brains[0], Math.random) : mine;
      step(match, [one, think(match, 1, brains[1], Math.random)]);
      match.events.forEach(react);
    }
  }
  for (const { side, cue } of cuesBetween(match, entered, match.t)) {
    playNamed(cue.sound);
    view.puff(match, side, cue);
  }
  // The server's updates can step back a little, and nothing should sound twice.
  entered = Math.max(entered, match.t);
  for (const { sound, gain } of alerts.check(match, viewer)) playNamed(sound, gain);
  ui.drawHud(match, dt);
  if (training) {
    ui.drawTraining(training);
    view.setCovered(ui.covered());
  }
  if (resultsIn > 0 && (resultsIn -= dt) <= 0) {
    if (mode === "demo") return openMenu();
    resultsAge = 0;
    playNamed("print");
    ui.showResults(match, names, viewer);
    go("results");
    if (mode === "online") drawStanding();
  }
}

function updateResults(dt: number, now: Input): void {
  const waited = resultsAge;
  resultsAge += dt;
  if (waited < MASHING && resultsAge >= MASHING) ui.focusMain();
  if (resultsAge >= MASHING) walkMenu(now);
}

/** Controllers have no clicks or Escape of their own, so what those would do happens here. Returns true if that used up this frame's input. */
function hearPad(code: PadCode | null): boolean {
  idle = 0;
  unlockAudioIfAllowed();
  if (mode === "demo" && screen === "fight") {
    openMenu();
    return true;
  }
  const from = screen;
  if (code === LEAVE) {
    if (ui.stopKey()) return true;
    if (screen === "menu") ui.focusMain();
    else openMenu();
  } else if (code === PRESS && screen !== "fight" && (screen !== "results" || resultsAge >= MASHING)) ui.press();
  else for (const which of isShortcut) if (code === trainingButtons[which]) shortcuts[which]();
  return screen !== from;
}

let before = performance.now();

function frame(time: number): void {
  const dt = Math.min(0.1, Math.max(0, (time - before) / 1000));
  before = time;
  const fps = meter.tick(time);
  if (fps !== null && settings.speed) {
    online.measure();
    ui.drawSpeed(describeSpeed(fps, online.ping));
  }
  crowd.update(screen === "menu" || screen === "waiting");
  const heard = readInput();
  let { now } = heard;
  for (const { code } of heard.news) {
    if (!hearPad(code)) continue;
    // Whatever moved on to this screen must not also do something on it.
    last = now;
    now = { ...now, punch: false, kick: false };
    break;
  }
  ui.setDevice(deviceNow(), isSilenced());
  if (heard.odd && screen === "menu") ui.setNotice("This browser can't read your controller's buttons. Try Chrome or Edge, or use the keyboard.");
  if (now.x || now.y || now.punch || now.kick || now.block) {
    idle = 0;
    if (mode === "demo" && screen === "fight") openMenu();
  }

  if (screen === "menu") updateMenu(dt, now);
  else if (screen === "fight") updateFight(dt, now);
  else if (screen === "results") updateResults(dt, now);
  else if (screen === "settings") updateSettings(dt, now, heard.pad.x);
  else walkMenu(now);
  last = now;

  if (film && match) view.drawFatality(match, film, time / 1000, dt);
  else if (match && screen !== "waiting") view.drawMatch(match, time / 1000, dt);
  else view.drawMenu(time / 1000, dt, screen === "waiting");
  // Each player hears their own fighter's theme, so two screens side by side can differ.
  playMusic(screen === "fight" && mode !== "demo" && match ? themes[match.fighters[viewer].spec.id] : null);
  requestAnimationFrame(frame);
}

window.addEventListener("pointerdown", () => {
  unlockAudio();
  idle = 0;
  if (mode === "demo" && screen === "fight") openMenu();
  else if (film && film.age > SKIP_AFTER) endFilm();
});
window.addEventListener("keydown", (e) => {
  unlockAudio();
  idle = 0;
  if (e.repeat || isTyping(e)) return;
  if (mode === "demo" && screen === "fight") {
    // Without this, the same press would go on to click the menu button it lands on.
    if (e.key === "Enter") e.preventDefault();
    return openMenu();
  }
  if (e.code === "Escape" && screen !== "menu") return openMenu();
  // Keys chosen for fighting do nothing else.
  if (e.ctrlKey || e.metaKey || e.altKey || isBound(e.code)) return;
  for (const which of isShortcut) if (e.code === shortcutKeys[which]) shortcuts[which]();
});
// A hidden tab stops drawing, so nothing else would tell the server that the keys were let go.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !pause) tellServer(noInput);
});
// Closing the tab or reloading is leaving, so the rival need not wait.
window.addEventListener("pagehide", () => online.close());
// Some browsers bring back a page just as it was, but the match is over by then.
window.addEventListener("pageshow", (e) => {
  if (e.persisted && (mode === "online" || screen === "waiting")) openMenu();
});

applySettings();
openMenu();
requestAnimationFrame(frame);
