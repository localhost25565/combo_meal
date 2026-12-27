import { isSilenced, play, playMusic, playNamed, setVolumes, toggleMute, unlockAudio, unlockAudioIfAllowed } from "./audio.ts";
import { fighterById, fighters } from "./data/fighters.ts";
import { finisherCalls, foodHits, sounds } from "./data/sounds.ts";
import { settleFlavors, skinFor, skins } from "./data/skins.ts";
import { themes } from "./data/themes.ts";
import { type Brain, createBrain, think } from "./game/ai.ts";
import { kits } from "./game/moves.ts";
import { Choice, type Purpose } from "./game/choice.ts";
import { Lobby, type Seat } from "./game/lobby.ts";
import { FPS, createMatch, matchWinner, noInput, step } from "./game/sim.ts";
import { type Training, chooseDrill, createTraining, createTrainingMatch, nextDummy, resetTraining, stepTraining, swapFlavors } from "./game/training.ts";
import type { GameEvent, Input, Match, Side } from "./game/types.ts";
import { deviceNow, deviceOf, isHere, isTyping, listen, padSeat, readInput, readSeat, rumble, setFighting, settleSeat } from "./input.ts";
import { emblemSvg } from "./logo.ts";
import { Meter, describeSpeed } from "./meter.ts";
import { type News, Online } from "./net/client.ts";
import { type Keys, noKeys, press, takeInput } from "./net/held.ts";
import { describeCrowd } from "./net/presence.ts";
import { Predictor } from "./net/predict.ts";
import { cleanName } from "./net/protocol.ts";
import { Crowd } from "./net/visitor.ts";
import { BACK, LEAVE, PRESS, type PadNews, trainingButtons } from "./pads.ts";
import { type Device, type Shortcut, menuCaps, shortcutKeys } from "./prompts.ts";
import { type BotLevel, botLevels, isBound, isCalm, saveSettings, settings } from "./settings.ts";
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

/** `versus` is two people at this computer. */
type Mode = "bot" | "online" | "demo" | "training" | "versus";

const saved = { name: localStorage.getItem("name") ?? "", cursor: Number(localStorage.getItem("fighter")) || 0 };
let playerName = saved.name;
let cursor = Math.min(fighters.length - 1, Math.max(0, saved.cursor));

const view = new View(document.querySelector<HTMLCanvasElement>("#stage")!);
// The dish lands a moment after the loser does, and only the view knows when.
view.onDish = () => playNamed("dish");
const online = new Online(receive);
const ui = new UI(document.querySelector<HTMLElement>("#ui")!, portraits(), playerName, {
  choose: (purpose) => openSelect(purpose),
  join: (code) => {
    joining = code;
    openSelect("join");
  },
  point: (index) => {
    if (connecting || !choice) return;
    if (choice[choice.step] === index) return confirm();
    choice.point(index);
    playNamed("move");
    drawSelect();
  },
  taste: (to) => {
    if (connecting || !choice?.taste(to)) return;
    playNamed("move");
    drawSelect();
  },
  confirm,
  friend: () => openFriend(),
  versus: () => openLobby(new Lobby(fighters.length, cursor, second)),
  change,
  moves: () => openMoves(),
  settings: () => {
    backTo = screen;
    ui.showSettings();
    go("settings");
  },
  back: goBack,
  menu: () => openMenu(),
  resume,
  drill: (index) => coach((t) => chooseDrill(t, index)),
  dummy: () => shortcuts.dummy(),
  recentre: () => shortcuts.middle(),
  flavor: () => shortcuts.flavor(),
  mute: () => ui.setMuted(toggleMute()),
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
/** Whether you, the practice bot and the dummy wear the second flavor. */
let second = localStorage.getItem("flavor") === "second";
let rivalSecond = localStorage.getItem("rivalFlavor") !== "usual";
let dummySecond = true;
/** Fighters standing where they are being chosen. Nobody fights in this one. */
let posing: Match | null = null;
/** Fighters being chosen, and the screen that led there. */
let choice: Choice | null = null;
let chosenFrom: Screen = "menu";
/** The screen that led to the settings or the list of moves, and whose moves those are. */
let backTo: Screen = "menu";
let reading = cursor;
/** The code of the match to join, once a fighter is chosen. */
let joining = "";
/** Who the bot was last asked to be, with one past the last fighter for a surprise, and who it turned out to be. */
const savedRival = localStorage.getItem("rival");
let rivalWanted = savedRival === null ? fighters.length : Math.min(fighters.length, Math.max(0, Number(savedRival) || 0));
let rivalNow = 0;
let rivalNowSecond = true;
/** Who stands in as the dummy. Until somebody is chosen, it is a copy of your own fighter. */
let dummyIs: number | null = null;
/** Matches won by each side since they first met. */
let score: [number, number] = [0, 0];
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
let hands: [Keys, Keys] = [noKeys(), noKeys()];
/** The two people at this computer, when there are two. */
let lobby = new Lobby(fighters.length, cursor);
/** What each of them last did, and seconds until their match starts or goes on. */
let lastBoth: [Input, Input] = [noInput, noInput];
let startsIn = 0;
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
/** A match that is waiting for somebody's connection or controller, and what to say about it. `left` counts down the seconds. */
let pause: { title: string; note?: string; left?: number } | null = null;
/** How things stand with a rematch. News can arrive before the receipt has printed. */
type Standing = { /** Why there cannot be one any more. */ off: string; lost: boolean; away: boolean; choosing: boolean; asked: boolean; wanted: boolean };
const noNews = (): Standing => ({ off: "", lost: false, away: false, choosing: false, asked: false, wanted: false });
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
  setFighting(next === "lobby" || (next === "fight" && mode !== "demo"), next === "lobby" || mode === "versus");
}

function openMenu(notice = ""): void {
  online.close();
  match = predictor = null;
  posing = null;
  choice = null;
  score = [0, 0];
  training = null;
  clearFilm();
  setPause(null);
  resultsIn = 0;
  view.setViewer(0);
  showAlone(cursor, second);
  view.setFighter(1, null);
  ui.setNotice(notice);
  ui.show("menu");
  go("menu");
}

/** Where a code is made or typed in, and where a friend's link leads. */
function openFriend(notice = ""): void {
  openMenu();
  ui.setInvite(invite);
  ui.setNotice(notice);
  ui.show("friend");
  go("friend");
}

const levels = Object.keys(botLevels) as BotLevel[];

function openSelect(purpose: Purpose): void {
  if (connecting) return;
  // From here on nobody is being waited for.
  if (screen === "waiting") openMenu();
  chosenFrom = screen;
  const mine = purpose === "training" && training && match ? fighters.indexOf(match.fighters[0].spec) : cursor;
  const theirs = purpose === "training" ? (dummyIs ?? mine) : rivalWanted;
  choice = new Choice(purpose, fighters.length, levels.length, { mine, theirs, level: levels.indexOf(settings.bot), seconds: [second, purpose === "training" ? dummySecond : rivalSecond] });
  if (purpose === "again") online.choosing(true);
  ui.setNotice("");
  drawSelect();
  ui.show("select");
  go("select");
}

function drawSelect(): void {
  if (!choice) return;
  view.setViewer(0);
  if (choice.reached("theirs")) pose(choice.mine, choice.surprise ? null : choice.theirs, [true, choice.step === "level"], choice.seconds);
  else {
    posing = null;
    showAlone(choice.mine, choice.seconds[0]);
    view.setFighter(1, null);
  }
  ui.drawSelect(choice);
}

/** One fighter on the plate, in either flavor. */
function showAlone(index: number, inSecond: boolean): void {
  const { id } = fighters[index]!;
  view.setFighter(0, id, inSecond ? skins[id] : null);
}

/** Stands two fighters next to each other to be looked at. Whoever is settled on cheers. */
function pose(one: number | null, two: number | null, settled: [boolean, boolean], seconds: [boolean, boolean]): void {
  const [a, b] = [fighters[one ?? 0]!, fighters[two ?? 0]!];
  posing = createTrainingMatch(a, b, one === null || two === null ? seconds : settleFlavors(a.id, b.id, seconds));
  for (const side of bothSides) {
    const f = posing.fighters[side];
    // Close together, to stand clear of what is written on both sides.
    f.x *= 0.72;
    view.setFighter(side, (side === 0 ? one : two) === null ? null : f.spec.id, skinFor(posing, side));
    if (settled[side]) f.state = "win";
  }
}

function confirm(): void {
  if (!choice || connecting) return;
  playNamed("pick");
  if (!choice.next()) return drawSelect();
  const { purpose, mine, theirs, level, seconds } = choice;
  cursor = mine;
  second = seconds[0];
  localStorage.setItem("flavor", second ? "second" : "usual");
  localStorage.setItem("fighter", String(cursor));
  switch (purpose) {
    case "bot":
      rivalWanted = theirs;
      rivalSecond = seconds[1];
      localStorage.setItem("rivalFlavor", rivalSecond ? "second" : "usual");
      localStorage.setItem("rival", String(rivalWanted));
      settings.bot = levels[level]!;
      saveSettings();
      return startLocal("bot");
    case "training":
      dummyIs = theirs === mine ? null : theirs;
      dummySecond = seconds[1];
      return startTraining(theirs);
    case "join": return enter({ t: "join", code: joining });
    case "again":
      backToResults();
      if (!standing.off && !standing.lost) rematch();
      return;
    default: return enter({ t: purpose });
  }
}

/** Other fighters, for whatever was being played. */
function change(): void {
  if (mode === "versus") openLobby(lobby);
  else openSelect(mode === "training" ? "training" : mode === "online" ? "again" : "bot");
}

/** Puts the match back in the ring after choosing fighters in it. */
function backToMatch(): void {
  choice = posing = null;
  if (!match) return;
  view.setViewer(viewer);
  dress(match);
  view.snap();
}

function backToResults(): void {
  backToMatch();
  ui.backToResults();
  go("results");
  drawStanding();
}

function openMoves(): void {
  if (!match) return;
  backTo = screen;
  reading = fighters.indexOf(match.fighters[viewer].spec);
  ui.drawMoves(fighters[reading]!);
  ui.show("moves");
  go("moves");
}

function openPaused(): void {
  ui.showPaused(training);
  go("paused");
}

function resume(): void {
  if (screen !== "paused") return;
  // Whatever was held when it stopped has to be pressed again.
  hands = [noKeys(), noKeys()];
  carry = 0;
  ui.show("fight");
  go("fight");
}

/** What Esc does, and the button for it on a controller. */
function goBack(): void {
  switch (screen) {
    case "menu": return;
    case "friend":
      closeInvite();
      return openMenu();
    case "settings":
    case "moves": return backTo === "paused" ? openPaused() : openMenu();
    case "select":
      if (connecting) {
        online.close();
        connecting = false;
        return ui.setNotice("");
      }
      playNamed("move");
      if (choice?.back()) return drawSelect();
      if (choice?.purpose === "again") online.choosing(false);
      if (chosenFrom === "friend") return openFriend();
      if (chosenFrom === "results") return backToResults();
      if (chosenFrom !== "paused") return openMenu();
      backToMatch();
      return openPaused();
    case "paused": return resume();
    case "fight":
      if (mode === "online" || mode === "demo" || !match) return openMenu();
      // With the match decided there is nothing left to stop, only a scene to skip.
      if (film) return film.age > SKIP_AFTER ? endFilm() : undefined;
      if (match.phase === "matchEnd" || (match.phase === "roundEnd" && matchWinner(match) !== undefined)) return;
      return openPaused();
    default: return openMenu();
  }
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
  if (connecting) return;
  connecting = true;
  ui.setNotice("Connecting...");
  playNamed("pick");
  online.enter({ ...request, name: cleanName(playerName), fighter: fighters[cursor]!.id, second });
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
      begin("online", createMatch(fighterById(a), fighterById(b), message.seconds), message.names, message.side);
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
      tell({ wanted: true, choosing: false });
      break;
    case "choosing":
      tell({ choosing: message.on });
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
      else if (choice?.purpose === "join") openFriend(message.message);
      else openMenu(message.message);
      break;
  }
}

/** The result is in, so the receipt still gets shown whatever happens to the connection. */
function matchOver(): boolean {
  return screen === "results" || resultsIn > 0 || (screen === "select" && choice?.purpose === "again");
}

function tell(change: Partial<Standing>): void {
  Object.assign(standing, change);
  if (screen === "results") drawStanding();
  // There is nobody left to choose a fighter against.
  else if (standing.off && screen === "select") backToResults();
}

function drawStanding(): void {
  const { off, lost, away, choosing, asked, wanted } = standing;
  const text = off || (lost ? "Connection lost. Reconnecting" : away ? `${rival()} lost connection. Waiting for them` : choosing ? `${rival()} is choosing a fighter` : asked ? `Waiting for ${rival()}` : wanted ? `${rival()} wants a rematch` : "");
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
  choice = posing = null;
  if (next !== "training") training = null;
  names = who;
  viewer = side;
  standing = noNews();
  setPause(null);
  predictor = next === "online" ? new Predictor(fresh, side) : null;
  hands = [noKeys(), noKeys()];
  startsIn = 0;
  carry = slow = resultsIn = 0;
  entered = -1;
  alerts.clear();
  clearFilm();
  view.setViewer(side);
  dress(fresh);
  ui.startMatch(fresh, who, side, next === "demo", next === "training", next === "online", next === "versus" ? devices() : null);
  go("fight");
}

/** Shows both fighters in the flavors they are wearing. */
function dress(m: Match): void {
  for (const f of m.fighters) view.setFighter(f.side, f.spec.id, skinFor(m, f.side));
}

/** `against` is who the bot was, for a rematch with the same one. */
function startLocal(next: "bot" | "demo", against?: number): void {
  const random = () => Math.floor(Math.random() * fighters.length);
  const mine = next === "demo" ? random() : cursor;
  if (next === "bot" && against === undefined) {
    const surprise = rivalWanted === fighters.length;
    rivalNow = surprise ? random() : rivalWanted;
    rivalNowSecond = surprise ? Math.random() < 0.5 : rivalSecond;
  }
  // The practice bot may be your own fighter, in the other flavor. The demo always shows two different ones.
  const theirs = next === "bot" ? rivalNow : (mine + 1 + Math.floor(Math.random() * (fighters.length - 1))) % fighters.length;
  const [a, b] = [fighters[mine]!, fighters[theirs]!];
  const fresh = createMatch(a, b, next === "bot" ? settleFlavors(a.id, b.id, [second, rivalNowSecond]) : undefined);
  brains = [createBrain(), next === "bot" ? createBrain(botLevels[settings.bot], true) : createBrain()];
  begin(next, fresh, next === "demo" ? ["Bot", "Bot"] : [cleanName(playerName), `${settings.bot} bot`], 0);
  fresh.events.forEach(react);
  fresh.events = [];
}

const bothSides = [0, 1] as const;

/** What the two at this computer are holding, for the hints. */
function devices(): [Device | null, Device | null] {
  const [a, b] = lobby.players;
  return [a && deviceOf(a.seat), b && deviceOf(b.seat)];
}

/** Where two people at this computer pick up something to play with, and choose their fighters. */
function openLobby(next: Lobby): void {
  // The same as for settings: a match being looked for must not be lost track of.
  if (connecting) return;
  online.close();
  setPause(null);
  clearFilm();
  match = null;
  lobby = next;
  lobby.unready();
  lastBoth = [noInput, noInput];
  startsIn = 0;
  view.setViewer(0);
  ui.setNotice("");
  drawLobby();
  ui.show("lobby");
  go("lobby");
}

function drawLobby(): void {
  const [a, b] = lobby.players;
  pose(a && a.cursor, b && b.cursor, [!!a?.ready, !!b?.ready], [!!a?.second, !!b?.second]);
  ui.drawLobby(lobby, devices());
}

function sitDown(seat: Seat | null): void {
  const side = seat && lobby.join(seat);
  if (seat === null || side === null) return;
  // The press that joins must not also choose.
  settleSeat(seat);
  lastBoth[side] = noInput;
  playNamed("pick");
  drawLobby();
}

function updateLobby(dt: number, both: [Input, Input], keys: string[]): void {
  for (const side of bothSides) {
    const player = lobby.players[side];
    if (!player) continue;
    if (!isHere(player.seat)) {
      lobby.leave(side);
      drawLobby();
      continue;
    }
    const [now, before] = [both[side], lastBoth[side]];
    if (lobby.move(side, now.x !== before.x ? now.x : 0, now.y !== before.y ? now.y : 0)) {
      playNamed("move");
      drawLobby();
    }
    if ((now.punch && !before.punch) || (now.kick && !before.kick)) {
      lobby.toggle(side);
      playNamed(player.ready ? "pick" : "move");
      drawLobby();
    }
  }
  lastBoth = both;
  for (const code of keys) for (const set of bothSides) if (isBound(code, set)) sitDown({ kind: "keys", set });
  // A moment for both to see that it is about to start, or to change their minds.
  startsIn = lobby.ready ? startsIn + dt : 0;
  if (startsIn > 0.8) startVersus();
}

function startVersus(): void {
  const [a, b] = lobby.players;
  if (!a || !b) return openLobby(lobby);
  const [one, two] = [fighters[a.cursor]!, fighters[b.cursor]!];
  const fresh = createMatch(one, two, settleFlavors(one.id, two.id, [a.second, b.second]));
  begin("versus", fresh, ["Player one", "Player two"], 0);
  fresh.events.forEach(react);
  fresh.events = [];
}

/** Whether a match between two people here has to wait, because a controller is gone or has only just come back. */
function heldUp(m: Match, dt: number): boolean {
  if (film || filmIn > 0 || m.phase === "matchEnd") return false;
  const missing = bothSides.filter((side) => !isHere(lobby.players[side]!.seat));
  if (missing.length) {
    const title = missing.length === 2 ? "Both controllers are disconnected" : `${names[missing[0]!]}'s controller is disconnected`;
    // The other player may have nothing but a controller.
    const other = lobby.players[missing[0] === 0 ? 1 : 0]!.seat;
    const { leave } = menuCaps(missing.length === 2 ? { kind: "keys" } : deviceOf(other));
    if (pause?.title !== title) setPause({ title, note: `Reconnect it and press a button, or leave with ${leave}` });
    startsIn = 1;
    return true;
  }
  if (startsIn <= 0) return false;
  if (pause?.title !== "Get ready") setPause({ title: "Get ready" });
  if ((startsIn -= dt) > 0) return true;
  setPause(null);
  // Everybody starts again with nothing held, as after a dropped connection.
  hands = [noKeys(), noKeys()];
  return false;
}

/** Any controller nobody is using can stand in for one that is gone. A browser may also see the same one as a new one. */
function standIn(index: number): void {
  const seat = padSeat(index);
  const side = bothSides.find((s) => !isHere(lobby.players[s]!.seat));
  if (!seat || side === undefined || lobby.whose(seat) !== null) return;
  lobby.players[side]!.seat = seat;
  settleSeat(seat);
  ui.setDevices(devices());
}

function startTraining(against: number): void {
  online.close();
  const mine = fighters[cursor]!;
  training = createTraining(mine);
  begin("training", createTrainingMatch(mine, fighters[against]!, settleFlavors(mine.id, fighters[against]!.id, [second, dummySecond])), [cleanName(playerName), "Dummy"], 0);
  ui.drawTraining(training);
}

/** Changes something about training while it is running. */
function coach(change: (t: Training, m: Match) => void): void {
  if (mode !== "training" || (screen !== "fight" && screen !== "paused") || !training || !match) return;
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
  if (mode === "versus") return startVersus();
  if (mode !== "online") return startLocal("bot", rivalNow);
  online.rematch(fighters[cursor]!.id, second);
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
      if (e.heavy && mode === "versus") for (const side of bothSides) rumble(e.side === side ? 0.7 : 0.35, lobby.players[side]?.seat);
      else if (e.heavy && mode !== "demo") rumble(e.side === viewer ? 0.7 : 0.35);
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
  walkMenu(now);
  if (idle > IDLE_SECONDS_BEFORE_DEMO) startLocal("demo");
}

function updateSelect(now: Input): void {
  if (!choice || connecting) return;
  if (!choice.move(now.x !== last.x ? now.x : 0, now.y !== last.y ? now.y : 0)) return;
  playNamed("move");
  drawSelect();
}

function updateMoves(now: Input): void {
  if (now.x === 0 || now.x === last.x) return;
  reading = (reading + now.x + fighters.length) % fighters.length;
  playNamed("move");
  ui.drawMoves(fighters[reading]!);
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

/** `both` is for two people at this computer, who each have their own input. */
function updateFight(dt: number, now: Input, both: [Input, Input]): void {
  if (!match) return;
  if (mode === "versus" && heldUp(match, dt)) return;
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
    press(hands[0], mode === "versus" ? both[0] : now, 0);
    press(hands[1], both[1], 0);
    while (carry >= 1 / FPS) {
      carry -= 1 / FPS;
      const mine = takeInput(hands[0]);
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
      step(match, [one, mode === "versus" ? takeInput(hands[1]) : think(match, 1, brains[1], Math.random)]);
      match.events.forEach(react);
    }
  }
  for (const { side, cue } of cuesBetween(match, entered, match.t)) {
    playNamed(cue.sound);
    view.puff(match, side, cue);
  }
  // The server's updates can step back a little, and nothing should sound twice.
  entered = Math.max(entered, match.t);
  for (const { sound, gain } of alerts.check(match, mode === "versus" ? null : viewer)) playNamed(sound, gain);
  ui.drawHud(match, dt);
  if (training) {
    ui.drawTraining(training);
  }
  if (resultsIn > 0 && (resultsIn -= dt) <= 0) {
    if (mode === "demo") return openMenu();
    resultsAge = 0;
    playNamed("print");
    if (match.winner !== null) score[match.winner]++;
    ui.showResults(match, names, viewer, score, mode === "versus");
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
function hearPad({ pad, code }: PadNews): boolean {
  idle = 0;
  unlockAudioIfAllowed();
  if (mode === "demo" && screen === "fight") {
    openMenu();
    return true;
  }
  const from = screen;
  const stick = code?.startsWith("stick");
  const seated = lobby.whose({ kind: "pad", index: pad, id: "" }) !== null;
  if (screen === "lobby" && !seated) {
    if (!stick) sitDown(padSeat(pad));
  } else if (screen === "fight" && mode === "versus" && !seated) {
    // Only the two players can leave, but anybody can lend them a controller.
    if (!stick) standIn(pad);
  } else if (code === LEAVE) {
    if (ui.stopKey()) return true;
    if (screen === "menu") ui.focusMain();
    else goBack();
  } else if (code === BACK && screen !== "fight" && screen !== "lobby") {
    if (!ui.stopKey()) goBack();
  } else if (code === PRESS && screen !== "fight" && screen !== "lobby" && (screen !== "results" || resultsAge >= MASHING)) ui.press();
  else if (screen === "fight") for (const which of isShortcut) if (code === trainingButtons[which]) shortcuts[which]();
  return screen !== from;
}

/** Each side's music in turn, round by round, when both players hear the same speakers. */
const musicSide = (m: Match): Side => (mode !== "versus" ? viewer : m.round % 2 ? 0 : 1);

let before = performance.now();

function frame(time: number): void {
  const dt = Math.min(0.1, Math.max(0, (time - before) / 1000));
  before = time;
  const fps = meter.tick(time);
  if (fps !== null && settings.speed) {
    online.measure();
    ui.drawSpeed(describeSpeed(fps, online.ping));
  }
  crowd.update(screen === "menu" || screen === "friend" || screen === "waiting");
  view.setCovered(...ui.covered());
  const heard = listen();
  // Two people at this computer are read one by one, and everyone else as one.
  const both: [Input, Input] = [noInput, noInput];
  let now = noInput;
  let padX = 0;
  if (screen === "lobby" || (screen === "fight" && mode === "versus")) {
    for (const side of bothSides) if (lobby.players[side]) both[side] = readSeat(side, lobby.players[side].seat);
    // Either of them can skip the scene that ends the match.
    now = { ...noInput, punch: both[0].punch || both[1].punch, kick: both[0].kick || both[1].kick };
  } else {
    const mine = readInput();
    now = mine.now;
    padX = mine.pad.x;
  }
  for (const news of heard.news) {
    if (!hearPad(news)) continue;
    // Whatever moved on to this screen must not also do something on it.
    last = now;
    now = { ...now, punch: false, kick: false };
    break;
  }
  if (ui.setDevice(deviceNow(), isSilenced())) {
    if (screen === "moves") ui.drawMoves(fighters[reading]!);
    else if (screen === "paused") ui.redrawPaused(training);
  }
  if (heard.odd) ui.setNotice("This browser can't read your controller's buttons. Try Chrome or Edge, or use the keyboard.");
  if (now.x || now.y || now.punch || now.kick || now.block) {
    idle = 0;
    if (mode === "demo" && screen === "fight") openMenu();
  }

  if (screen === "menu") updateMenu(dt, now);
  else if (screen === "fight") updateFight(dt, now, both);
  else if (screen === "lobby") updateLobby(dt, both, heard.keys);
  else if (screen === "results") updateResults(dt, now);
  else if (screen === "settings") updateSettings(dt, now, padX);
  else if (screen === "select") updateSelect(now);
  else if (screen === "moves") updateMoves(now);
  else {
    walkMenu(now);
    if (screen === "paused" && now.x !== 0 && now.x !== last.x) ui.moveAcross(now.x);
  }
  last = now;

  const shown = posing ?? (screen === "select" ? null : match);
  // A match that has been stopped is still there behind the menu, but nothing in it moves.
  const still = shown === match && screen !== "fight" && screen !== "results";
  if (film && match) view.drawFatality(match, film, time / 1000, dt);
  else if (shown) view.drawMatch(shown, time / 1000, still ? 0 : dt);
  else view.drawMenu(time / 1000, dt, screen === "waiting");
  // Each player hears their own fighter's theme, so two screens side by side can differ.
  const playing = screen === "fight" || (screen !== "results" && screen !== "lobby" && !choice);
  playMusic(playing && mode !== "demo" && match ? themes[match.fighters[musicSide(match)].spec.id] : null);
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
  if (e.code === "Escape") return goBack();
  // Keys chosen for fighting do nothing else.
  if (e.ctrlKey || e.metaKey || e.altKey || isBound(e.code)) return;
  if (screen === "fight") for (const which of isShortcut) if (e.code === shortcutKeys[which]) shortcuts[which]();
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
if (invite) openFriend();
else openMenu();
requestAnimationFrame(frame);
