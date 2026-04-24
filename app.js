"use strict";

const suits = ["m", "p", "s"];
const winds = ["譚ｱ", "蜊・, "隘ｿ", "蛹・];
const names = ["", "CPU蜊・, "CPU隘ｿ", "CPU蛹・];
const honorLabels = ["譚ｱ", "蜊・, "隘ｿ", "蛹・, "逋ｽ", "逋ｼ", "荳ｭ"];
const CPU_DRAW_DELAY_MS = 900;
const CPU_DISCARD_DELAY_MS = 1150;
const state = {
  players: [],
  wall: [],
  deadWall: [],
  doraIndicators: [],
  uraIndicators: [],
  roundWind: 0,
  handNumber: 0,
  dealer: 0,
  turn: 0,
  honba: 0,
  riichiBank: 0,
  lastDiscard: null,
  lastDiscarder: null,
  waitingForPlayerDiscard: false,
  awaitingRon: false,
  lastCallOpportunity: null,
  lastWin: null,
  gameOver: false,
  log: []
};

let nextTileId = 1;

const els = {
  scoreboard: document.querySelector("#scoreboard"),
  roundLabel: document.querySelector("#roundLabel"),
  honbaLabel: document.querySelector("#honbaLabel"),
  riichiBankLabel: document.querySelector("#riichiBankLabel"),
  wallCount: document.querySelector("#wallCount"),
  doraIndicators: document.querySelector("#doraIndicators"),
  discardBoard: document.querySelector("#discardBoard"),
  log: document.querySelector("#log"),
  playerHand: document.querySelector("#playerHand"),
  turnLabel: document.querySelector("#turnLabel"),
  statusLabel: document.querySelector("#statusLabel"),
  waitLabel: document.querySelector("#waitLabel"),
  playerMelds: document.querySelector("#playerMelds"),
  drawButton: document.querySelector("#drawButton"),
  riichiButton: document.querySelector("#riichiButton"),
  tsumoButton: document.querySelector("#tsumoButton"),
  ronButton: document.querySelector("#ronButton"),
  newGameButton: document.querySelector("#newGameButton")
};

function tile(type, value, red = false) {
  const id = `${type}${value}${red ? "r" : ""}-${nextTileId}`;
  nextTileId += 1;
  return { type, value, red, id };
}

function tileKey(t) {
  return `${t.type}${t.value}`;
}

function tileOrder(t) {
  const typeBase = { m: 0, p: 10, s: 20, z: 30 }[t.type];
  return typeBase + t.value + (t.red ? -0.1 : 0);
}

function tileText(t) {
  if (t.type === "z") return honorLabels[t.value - 1];
  if (t.red) return `襍､5${labelSuit(t.type)}`;
  return `${t.value}${labelSuit(t.type)}`;
}

function shortTileText(t) {
  return tileGlyph(t);
}

function tileGlyph(t) {
  const glyphs = {
    m: ["・, "・, "・, "・, "・, "・, "・, "・, "・],
    s: ["・, "・, "・, "・, "・, "・, "・, "・, "・],
    p: ["・, "・, "・, "・, "・, "・, "・, "", "｡"],
    z: ["", "・, "・, "・, "・, "・, "・]
  };
  return glyphs[t.type][t.value - 1];
}

function labelSuit(type) {
  return { m: "關ｬ", p: "遲・, s: "邏｢" }[type];
}

function tileClass(t) {
  if (t.type === "m") return "man";
  if (t.type === "p") return "pin";
  if (t.type === "s") return "sou";
  return "honor";
}

function buildWall() {
  const wall = [];
  for (const suit of suits) {
    for (let value = 1; value <= 9; value += 1) {
      for (let i = 0; i < 4; i += 1) wall.push(tile(suit, value, value === 5 && i === 0));
    }
  }
  for (let value = 1; value <= 7; value += 1) {
    for (let i = 0; i < 4; i += 1) wall.push(tile("z", value));
  }
  return shuffle(wall);
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function newGame() {
  state.players = names.map((name, seat) => ({
    name,
    seat,
    points: 25000,
    hand: [],
    discards: [],
    riichi: false,
    riichiPending: false,
    ippatsu: false,
    furiten: false,
    menzen: true
  }));
  state.roundWind = 0;
  state.handNumber = 0;
  state.dealer = 0;
  state.turn = 0;
  state.honba = 0;
  state.riichiBank = 0;
  state.gameOver = false;
  state.log = [];
  addLog("譁ｰ縺励＞蜊願腰繧帝幕蟋九＠縺ｾ縺励◆縲・);
  startHand();
}

function startHand() {
  state.wall = buildWall();
  state.deadWall = state.wall.splice(-14);
  state.doraIndicators = [state.deadWall[4]];
  state.uraIndicators = [state.deadWall[9]];
  state.lastDiscard = null;
  state.lastDiscarder = null;
  state.waitingForPlayerDiscard = false;
  state.awaitingRon = false;
  state.lastCallOpportunity = null;
  state.lastWin = null;
  state.turn = state.dealer;
  for (const p of state.players) {
    p.hand = [];
    p.discards = [];
    p.riichi = false;
    p.riichiPending = false;
    p.ippatsu = false;
    p.furiten = false;
    p.menzen = true;
    p.openMelds = [];
  }
  for (let r = 0; r < 13; r += 1) {
    for (const p of state.players) p.hand.push(drawTile());
  }
  sortHands();
  addLog(`${roundName()} ${state.honba}譛ｬ蝣ｴ縲ゅラ繝ｩ陦ｨ遉ｺ迚後・${tileText(state.doraIndicators[0])}縲Ａ);
  if (state.turn === 0) {
    drawForCurrent();
  } else {
    setTimeout(cpuLoop, CPU_DRAW_DELAY_MS);
  }
  render();
}

function drawTile() {
  return state.wall.shift();
}

function drawForCurrent() {
  if (state.wall.length <= 0) {
    exhaustiveDraw();
    return;
  }
  const player = state.players[state.turn];
  const drawn = drawTile();
  player.hand.push(drawn);
  player.drawnId = drawn.id;
  if (player.seat === 0) {
    state.waitingForPlayerDiscard = true;
    addLog(`縺ゅ↑縺溘・繝・Δ: ${tileText(drawn)}`);
  }
  render();
}

function cpuLoop() {
  if (state.gameOver || state.turn === 0) return;
  if (state.wall.length <= 0) {
    exhaustiveDraw();
    return;
  }
  const player = state.players[state.turn];
  const drawn = drawTile();
  player.hand.push(drawn);
  player.drawnId = drawn.id;
  render();
  setTimeout(() => {
    if (state.gameOver || state.turn !== player.seat) return;
    if (canWin(player.hand) && Math.random() < 0.45) {
      win(state.turn, null, true);
      return;
    }
    const discard = chooseDiscard(player);
    discardTile(state.turn, discard.id);
  }, CPU_DISCARD_DELAY_MS);
}

function chooseDiscard(player) {
  const counts = countsFromTiles(player.hand);
  const sorted = [...player.hand].sort((a, b) => {
    const ca = counts[tileKey(a)];
    const cb = counts[tileKey(b)];
    const edgeA = a.type !== "z" && (a.value === 1 || a.value === 9) ? -0.2 : 0;
    const edgeB = b.type !== "z" && (b.value === 1 || b.value === 9) ? -0.2 : 0;
    const honorA = a.type === "z" ? -0.3 : 0;
    const honorB = b.type === "z" ? -0.3 : 0;
    return (ca + edgeA + honorA) - (cb + edgeB + honorB);
  });
  return sorted[0];
}

function discardTile(seat, tileId) {
  const player = state.players[seat];
  const index = player.hand.findIndex((t) => t.id === tileId);
  if (index < 0) return;
  const fromDraw = tileId === player.drawnId;
  if (seat === 0 && player.riichi && !player.riichiPending && !fromDraw) {
    addLog("繝ｪ繝ｼ繝∝ｾ後・繝・Δ蛻・ｊ縺ｮ縺ｿ縺ｧ縺吶・);
    render();
    return;
  }
  if (seat === 0 && player.riichi && fromDraw && canTsumoPlayer()) {
    player.furiten = true;
    addLog("荳翫′繧顔煙繧定ｦ矩・＠縺溘◆繧√ヵ繝ｪ繝・Φ縺ｧ縺吶・);
  }
  const [discarded] = player.hand.splice(index, 1);
  discarded.discardType = fromDraw ? "tsumogiri" : "tedashi";
  discarded.riichiDiscard = player.riichiPending;
  const wasRiichiPending = player.riichiPending;
  player.riichiPending = false;
  if (player.riichi && !wasRiichiPending && fromDraw) player.ippatsu = false;
  delete player.drawnId;
  player.discards.push(discarded);
  state.lastDiscard = discarded;
  state.lastDiscarder = seat;
  state.waitingForPlayerDiscard = false;
  state.awaitingRon = false;
  state.lastCallOpportunity = seat === 0 ? null : getCallOpportunity(discarded);
  addLog(`${player.name} 謇・${tileText(discarded)}・・{fromDraw ? "繝・Δ蛻・ｊ" : "謇句・縺・}・荏);

  const ronWinner = findRonWinner(seat, discarded);
  if (ronWinner === 0) {
    state.turn = 0;
    state.awaitingRon = true;
    state.lastCallOpportunity = null;
    addLog(`${player.name}縺ｮ${tileText(discarded)}繧偵Ο繝ｳ縺ｧ縺阪∪縺吶Ａ);
    render();
    return;
  }
  if (ronWinner !== null) {
    win(ronWinner, seat, false);
    return;
  }
  if (seat !== 0 && state.lastCallOpportunity) {
    state.turn = 0;
    addLog(`${state.lastCallOpportunity.join("繝ｻ")}縺ｧ縺阪∪縺吶Ａ);
    render();
    return;
  }
  nextTurn();
}

function nextTurn() {
  state.turn = (state.turn + 1) % 4;
  if (state.turn === 0) {
    drawForCurrent();
  } else {
    render();
    setTimeout(cpuLoop, CPU_DRAW_DELAY_MS);
  }
}

function findRonWinner(discarder, discarded) {
  for (let offset = 1; offset < 4; offset += 1) {
    const seat = (discarder + offset) % 4;
    if (canRonSeat(seat, discarded)) return seat;
  }
  return null;
}

function canRonPlayer(discarded) {
  if (state.lastDiscarder === 0 || !discarded) return false;
  return findRonWinner(state.lastDiscarder, discarded) === 0;
}

function canRonSeat(seat, discarded) {
  const player = state.players[seat];
  if (!player || !discarded || seat === state.lastDiscarder) return false;
  if (player.furiten) return false;
  return evaluateHand([...player.hand, discarded], {
    seat,
    tsumo: false,
    winningTile: discarded,
    roundWind: state.roundWind,
    riichi: player.riichi,
    ippatsu: player.ippatsu,
    menzen: player.menzen
  }).valid;
}

function tryRiichi() {
  const player = state.players[0];
  if (player.riichi || player.points < 1000 || !player.menzen || !state.waitingForPlayerDiscard || player.hand.length !== 14) return;
  if (!isTenpai(player.hand)) {
    addLog("縺ｾ縺繝・Φ繝代う縺励※縺・↑縺・◆繧√Μ繝ｼ繝√〒縺阪∪縺帙ｓ縲・);
    render();
    return;
  }
  player.points -= 1000;
  player.riichi = true;
  player.riichiPending = true;
  player.ippatsu = true;
  state.riichiBank += 1;
  addLog("縺ゅ↑縺溘・繝ｪ繝ｼ繝√ｒ螳｣險縺励∪縺励◆縲ょｮ｣險迚後ｒ驕ｸ繧薙〒縺上□縺輔＞縲・);
  render();
}

function tryTsumo() {
  const player = state.players[0];
  if (!state.waitingForPlayerDiscard) return;
  const result = tsumoResultPlayer();
  if (!result.valid) {
    addLog("蠖ｹ縺後≠繧句柱莠・ｽ｢縺ｧ縺ｯ縺ゅｊ縺ｾ縺帙ｓ縲・);
    render();
    return;
  }
  win(0, null, true, result);
}

function tsumoResultPlayer() {
  const player = state.players[0];
  return evaluateHand(player.hand, {
    seat: 0,
    tsumo: true,
    winningTile: player.hand[player.hand.length - 1],
    roundWind: state.roundWind,
    riichi: player.riichi,
    ippatsu: player.ippatsu,
    menzen: player.menzen
  });
}

function canTsumoPlayer() {
  return tsumoResultPlayer().valid;
}

function tryRon() {
  if (!canRonPlayer(state.lastDiscard)) {
    addLog("繝ｭ繝ｳ縺ｧ縺阪ｋ蠖｢縺ｧ縺ｯ縺ゅｊ縺ｾ縺帙ｓ縲・);
    render();
    return;
  }
  win(0, state.lastDiscarder, false);
}

function passRon() {
  if ((!state.awaitingRon && !state.lastCallOpportunity) || state.lastDiscarder === null) return;
  if (state.awaitingRon && canRonPlayer(state.lastDiscard)) {
    state.players[0].furiten = true;
    addLog("荳翫′繧顔煙繧定ｦ矩・＠縺溘◆繧√ヵ繝ｪ繝・Φ縺ｧ縺吶・);
  }
  addLog(state.awaitingRon ? "繝ｭ繝ｳ繧定ｦ矩√ｊ縺ｾ縺励◆縲・ : "魑ｴ縺阪ｒ隕矩√ｊ縺ｾ縺励◆縲・);
  state.awaitingRon = false;
  state.lastCallOpportunity = null;
  state.turn = state.lastDiscarder;
  nextTurn();
}

function callMeld(action) {
  if (!state.lastCallOpportunity || !state.lastCallOpportunity.includes(action) || !state.lastDiscard) return;
  const player = state.players[0];
  const discarded = state.lastDiscard;
  let used = [];
  if (action === "繝昴Φ") {
    used = takeMatchingTiles(player.hand, discarded, 2);
  } else if (action === "繝√・") {
    used = takeChiTiles(player.hand, discarded);
  }
  if (used.length === 0) return;
  player.menzen = false;
  player.riichiPending = false;
  state.players.forEach((p) => {
    p.ippatsu = false;
  });
  player.openMelds = player.openMelds || [];
  player.openMelds.push({ action, tiles: [...used, discarded] });
  state.awaitingRon = false;
  state.lastCallOpportunity = null;
  state.turn = 0;
  state.waitingForPlayerDiscard = true;
  addLog(`縺ゅ↑縺溘・${action}縺励∪縺励◆縲よ遠迚後＠縺ｦ縺上□縺輔＞縲Ａ);
  render();
}

function takeMatchingTiles(hand, target, count) {
  const used = [];
  for (let i = hand.length - 1; i >= 0 && used.length < count; i -= 1) {
    const t = hand[i];
    if (t.type === target.type && t.value === target.value) {
      used.push(...hand.splice(i, 1));
    }
  }
  return used.length === count ? used : [];
}

function takeChiTiles(hand, target) {
  if (target.type === "z") return [];
  const patterns = [
    [target.value - 2, target.value - 1],
    [target.value - 1, target.value + 1],
    [target.value + 1, target.value + 2]
  ].filter((pattern) => pattern.every((value) => value >= 1 && value <= 9));
  for (const pattern of patterns) {
    const indexes = pattern.map((value) => hand.findIndex((t) => t.type === target.type && t.value === value));
    if (indexes.every((index) => index >= 0) && new Set(indexes).size === 2) {
      return indexes.sort((a, b) => b - a).flatMap((index) => hand.splice(index, 1));
    }
  }
  return [];
}

function getCallOpportunity(discarded) {
  if (!discarded || state.lastDiscarder === 0 || state.awaitingRon) return null;
  const player = state.players[0];
  const sameCount = player.hand.filter((t) => t.type === discarded.type && t.value === discarded.value).length;
  const options = [];
  if (sameCount >= 2) options.push("繝昴Φ");
  if (sameCount >= 3) options.push("繧ｫ繝ｳ");
  const leftSeat = (state.lastDiscarder + 1) % 4 === 0;
  if (leftSeat && discarded.type !== "z") {
    const values = player.hand
      .filter((t) => t.type === discarded.type)
      .map((t) => t.value);
    const has = (value) => values.includes(value);
    const v = discarded.value;
    if ((has(v - 2) && has(v - 1)) || (has(v - 1) && has(v + 1)) || (has(v + 1) && has(v + 2))) {
      options.push("繝√・");
    }
  }
  return options.length ? options : null;
}

function win(winnerSeat, loserSeat, tsumo, knownResult = null) {
  const winner = state.players[winnerSeat];
  const hand = tsumo ? winner.hand : [...winner.hand, state.lastDiscard];
  const result = evaluateHand(hand, {
    seat: winnerSeat,
    tsumo,
    winningTile: tsumo ? hand[hand.length - 1] : state.lastDiscard,
    roundWind: state.roundWind,
    riichi: winner.riichi,
    ippatsu: winner.ippatsu,
    uraIndicators: winner.riichi ? state.uraIndicators : [],
    menzen: winner.menzen
  });
  if (!result.valid) return;

  const honbaBonus = state.honba * 300;
  const riichiBonus = state.riichiBank * 1000;
  let paymentText = "";
  if (tsumo) {
    const payments = tsumoPayments(result, winnerSeat === state.dealer);
    const paid = [];
    for (let i = 0; i < 4; i += 1) {
      if (i === winnerSeat) continue;
      const pay = payments[i === state.dealer ? "dealer" : "child"] + (state.honba * 100);
      state.players[i].points -= pay;
      winner.points += pay;
      paid.push(`${state.players[i].name} ${pay.toLocaleString()}`);
    }
    paymentText = paid.join(" / ");
  } else {
    const pay = ronPayment(result, winnerSeat === state.dealer) + honbaBonus;
    state.players[loserSeat].points -= pay;
    winner.points += pay;
    paymentText = `${state.players[loserSeat].name} ${pay.toLocaleString()}`;
  }
  winner.points += riichiBonus;
  state.riichiBank = 0;
  state.lastWin = {
    winner: winner.name,
    method: tsumo ? "繝・Δ" : "繝ｭ繝ｳ",
    yaku: result.yaku,
    han: result.han,
    fu: result.fu,
    payment: paymentText,
    riichiBonus,
    uraIndicators: winner.riichi ? state.uraIndicators : []
  };
  winner.ippatsu = false;
  addLog(`${winner.name} ${tsumo ? "繝・Δ" : "繝ｭ繝ｳ"}縲・{result.yaku.join("縲・)} ${result.han}鄙ｻ${result.fu}隨ｦ縲Ａ);
  render();
  advanceHand(winnerSeat === state.dealer);
}

function exhaustiveDraw() {
  const tenpai = state.players.map((p) => isTenpai(p.hand));
  const readyCount = tenpai.filter(Boolean).length;
  if (readyCount > 0 && readyCount < 4) {
    const gain = 3000 / readyCount;
    const loss = 3000 / (4 - readyCount);
    state.players.forEach((p, i) => {
      p.points += tenpai[i] ? gain : -loss;
    });
  }
  addLog(`豬∝ｱ縲ゅユ繝ｳ繝代う: ${tenpai.map((v, i) => (v ? state.players[i].name : null)).filter(Boolean).join("縲・) || "縺ｪ縺・}`);
  advanceHand(tenpai[state.dealer]);
}

function advanceHand(dealerContinues) {
  state.waitingForPlayerDiscard = false;
  state.awaitingRon = false;
  state.honba = dealerContinues ? state.honba + 1 : 0;
  if (!dealerContinues) {
    state.dealer = (state.dealer + 1) % 4;
    state.handNumber += 1;
    if (state.handNumber >= 4) {
      state.handNumber = 0;
      state.roundWind += 1;
    }
  }
  if (state.roundWind >= 2) {
    endGame();
    return;
  }
  setTimeout(startHand, 3200);
  render();
}

function endGame() {
  state.gameOver = true;
  const ranking = [...state.players].sort((a, b) => b.points - a.points);
  const uma = [50000, 10000, -10000, -30000];
  const lines = ranking.map((p, i) => {
    const pointScore = (p.points - 30000) / 1000;
    const total = pointScore + uma[i] / 1000;
    return `${i + 1}菴・${p.name}: ${total.toFixed(1)}pt`;
  });
  addLog(`蜊願腰邨ゆｺ・・{lines.join(" / ")}`);
  render();
}

function canWin(hand) {
  return evaluateHand(hand, {
    seat: 1,
    tsumo: true,
    winningTile: hand[hand.length - 1],
    roundWind: state.roundWind,
    riichi: false,
    menzen: true
  }).valid;
}

function evaluateHand(hand, ctx) {
  if (hand.length % 3 !== 2) return { valid: false };
  const counts = countArray(hand);
  const yakuman = getYakuman(counts, hand);
  if (yakuman.length > 0) {
    return { valid: true, yaku: yakuman, han: yakuman.length * 13, fu: 0, yakuman: yakuman.length };
  }
  const standard = isStandardWin(counts);
  const sevenPairs = isSevenPairs(counts);
  if (!standard && !sevenPairs) return { valid: false };

  const yaku = [];
  if (ctx.riichi) yaku.push("繝ｪ繝ｼ繝・);
  if (ctx.riichi && ctx.ippatsu) yaku.push("荳逋ｺ");
  if (ctx.tsumo && ctx.menzen) yaku.push("髢蜑肴ｸ・・鞫ｸ蜥・);
  if (isTanyao(hand)) yaku.push("譁ｭ荵井ｹ・);
  if (sevenPairs) yaku.push("荳・ｯｾ蟄・);
  if (standard && ctx.menzen && isPinfu(counts, ctx)) yaku.push("蟷ｳ蜥・);
  if (standard && isToitoi(counts)) yaku.push("蟇ｾ縲・柱");
  if (isHonroutou(hand)) yaku.push("豺ｷ閠・ｭ");
  const flush = getFlushYaku(hand, ctx.menzen);
  if (flush) yaku.push(flush);
  const yakuhai = countYakuhai(counts, ctx);
  for (let i = 0; i < yakuhai; i += 1) yaku.push("蠖ｹ迚・);

  if (yaku.length === 0) return { valid: false };
  const yakuHan = yaku.reduce((sum, name) => sum + getYakuHan(name, ctx.menzen), 0);
  const dora = countDora(hand);
  const uraDora = ctx.uraIndicators ? countIndicatorDora(hand, ctx.uraIndicators) : 0;
  const han = yakuHan + dora + uraDora;
  if (dora > 0) yaku.push(`繝峨Λ${dora}`);
  if (uraDora > 0) yaku.push(`陬上ラ繝ｩ${uraDora}`);
  const fu = sevenPairs ? 25 : estimateFu(counts, ctx, yaku);
  return { valid: true, yaku, han, fu };
}

function getYakuHan(name, menzen) {
  const table = {
    "繝ｪ繝ｼ繝・: 1,
    "荳逋ｺ": 1,
    "髢蜑肴ｸ・・鞫ｸ蜥・: 1,
    "譁ｭ荵井ｹ・: 1,
    "蟷ｳ蜥・: 1,
    "蠖ｹ迚・: 1,
    "荳・ｯｾ蟄・: 2,
    "蟇ｾ縲・柱": 2,
    "豺ｷ閠・ｭ": 2,
    "豺ｷ荳濶ｲ": menzen ? 3 : 2,
    "貂・ｸ濶ｲ": menzen ? 6 : 5
  };
  return table[name] || 0;
}

function getYakuman(counts, hand) {
  const yaku = [];
  if (isKokushi(counts)) yaku.push("蝗ｽ螢ｫ辟｡蜿・);
  if (counts[31] >= 3 && counts[32] >= 3 && counts[33] >= 3) yaku.push("螟ｧ荳牙・");
  if (hand.every((t) => t.type === "z")) yaku.push("蟄嶺ｸ濶ｲ");
  if (hand.every((t) => t.type !== "z" && (t.value === 1 || t.value === 9))) yaku.push("貂・・ｭ");
  return yaku;
}

function isKokushi(counts) {
  const terminals = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  return terminals.every((index) => counts[index] >= 1) && terminals.some((index) => counts[index] >= 2);
}

function countArray(hand) {
  const counts = Array(34).fill(0);
  for (const t of hand) counts[tileIndex(t)] += 1;
  return counts;
}

function countsFromTiles(hand) {
  return hand.reduce((acc, t) => {
    acc[tileKey(t)] = (acc[tileKey(t)] || 0) + 1;
    return acc;
  }, {});
}

function tileIndex(t) {
  if (t.type === "m") return t.value - 1;
  if (t.type === "p") return 9 + t.value - 1;
  if (t.type === "s") return 18 + t.value - 1;
  return 27 + t.value - 1;
}

function indexTypeValue(index) {
  if (index < 9) return ["m", index + 1];
  if (index < 18) return ["p", index - 8];
  if (index < 27) return ["s", index - 17];
  return ["z", index - 26];
}

function isStandardWin(counts) {
  for (let i = 0; i < 34; i += 1) {
    if (counts[i] >= 2) {
      const copy = [...counts];
      copy[i] -= 2;
      if (canMakeMelds(copy)) return true;
    }
  }
  return false;
}

function canMakeMelds(counts) {
  const first = counts.findIndex((n) => n > 0);
  if (first === -1) return true;
  if (counts[first] >= 3) {
    counts[first] -= 3;
    if (canMakeMelds(counts)) return true;
    counts[first] += 3;
  }
  const [type, value] = indexTypeValue(first);
  if (type !== "z" && value <= 7 && counts[first + 1] > 0 && counts[first + 2] > 0) {
    counts[first] -= 1;
    counts[first + 1] -= 1;
    counts[first + 2] -= 1;
    if (canMakeMelds(counts)) return true;
    counts[first] += 1;
    counts[first + 1] += 1;
    counts[first + 2] += 1;
  }
  return false;
}

function isSevenPairs(counts) {
  return counts.filter((n) => n === 2).length === 7;
}

function isTanyao(hand) {
  return hand.every((t) => t.type !== "z" && t.value > 1 && t.value < 9);
}

function isPinfu(counts, ctx) {
  return findPinfuPattern([...counts], ctx);
}

function findPinfuPattern(counts, ctx) {
  for (let pair = 0; pair < 34; pair += 1) {
    if (counts[pair] < 2 || isValuePair(pair, ctx)) continue;
    const copy = [...counts];
    copy[pair] -= 2;
    if (canMakeOnlySequences(copy)) return true;
  }
  return false;
}

function isValuePair(index, ctx) {
  return index === 27 + ctx.seat || index === 27 + ctx.roundWind || index >= 31;
}

function canMakeOnlySequences(counts) {
  const first = counts.findIndex((n) => n > 0);
  if (first === -1) return true;
  const [type, value] = indexTypeValue(first);
  if (type === "z" || value > 7 || counts[first + 1] <= 0 || counts[first + 2] <= 0) return false;
  counts[first] -= 1;
  counts[first + 1] -= 1;
  counts[first + 2] -= 1;
  const ok = canMakeOnlySequences(counts);
  counts[first] += 1;
  counts[first + 1] += 1;
  counts[first + 2] += 1;
  return ok;
}

function isToitoi(counts) {
  return counts.filter((n) => n === 3 || n === 4).length === 4;
}

function isHonroutou(hand) {
  return hand.every((t) => t.type === "z" || t.value === 1 || t.value === 9);
}

function getFlushYaku(hand, menzen) {
  const suitSet = new Set(hand.filter((t) => t.type !== "z").map((t) => t.type));
  if (suitSet.size !== 1) return null;
  const hasHonor = hand.some((t) => t.type === "z");
  return hasHonor ? "豺ｷ荳濶ｲ" : "貂・ｸ濶ｲ";
}

function countYakuhai(counts, ctx) {
  let total = 0;
  const seatWindIndex = 27 + ctx.seat;
  const roundWindIndex = 27 + ctx.roundWind;
  for (const idx of [seatWindIndex, roundWindIndex, 31, 32, 33]) {
    if (counts[idx] >= 3) total += 1;
  }
  return total;
}

function countDora(hand) {
  let total = hand.filter((t) => t.red).length;
  total += countIndicatorDora(hand, state.doraIndicators);
  return total;
}

function countIndicatorDora(hand, indicators) {
  let total = 0;
  for (const indicator of indicators) {
    const dora = nextDora(indicator);
    total += hand.filter((t) => t.type === dora.type && t.value === dora.value).length;
  }
  return total;
}

function nextDora(indicator) {
  if (indicator.type !== "z") return { type: indicator.type, value: indicator.value === 9 ? 1 : indicator.value + 1 };
  if (indicator.value <= 4) return { type: "z", value: indicator.value === 4 ? 1 : indicator.value + 1 };
  return { type: "z", value: indicator.value === 7 ? 5 : indicator.value + 1 };
}

function estimateFu(counts, ctx, yaku = []) {
  if (yaku.includes("蟷ｳ蜥・)) return ctx.tsumo ? 20 : 30;
  let fu = 20;
  if (!ctx.tsumo) fu += 10;
  if (ctx.tsumo) fu += 2;
  counts.forEach((n, i) => {
    if (n >= 3) {
      const terminalOrHonor = i >= 27 || [0, 8, 9, 17, 18, 26].includes(i);
      fu += terminalOrHonor ? 8 : 4;
    }
  });
  return Math.ceil(fu / 10) * 10;
}

function basePoints(result) {
  if (result.yakuman) return 8000 * result.yakuman;
  if (result.han >= 13) return 8000;
  if (result.han >= 11) return 6000;
  if (result.han >= 8) return 4000;
  if (result.han >= 6) return 3000;
  if (isMangan(result.han, result.fu)) return 2000;
  return result.fu * (2 ** (result.han + 2));
}

function isMangan(han, fu) {
  return han >= 5 || (han === 4 && fu >= 30) || (han === 3 && fu >= 60);
}

function ronPayment(result, dealerWin) {
  return roundHundred(basePoints(result) * (dealerWin ? 6 : 4));
}

function tsumoPayments(result, dealerWin) {
  const base = basePoints(result);
  if (dealerWin) {
    const each = roundHundred(base * 2);
    return { dealer: each, child: each };
  }
  return { dealer: roundHundred(base * 2), child: roundHundred(base) };
}

function roundHundred(n) {
  return Math.ceil(n / 100) * 100;
}

function isTenpai(hand) {
  if (hand.length % 3 !== 1 && hand.length % 3 !== 2) return false;
  if (hand.length % 3 === 2) {
    return hand.some((_, discardIndex) => {
      const testHand = hand.filter((__, index) => index !== discardIndex);
      return canCompleteWithAnyTile(testHand);
    });
  }
  return canCompleteWithAnyTile(hand);
}

function canCompleteWithAnyTile(testHand) {
  return getWaitTilesForBase(testHand, state.players[0]).length > 0;
}

function getPlayerWaitInfo() {
  const player = state.players[0];
  if (!player || player.hand.length < 13) return null;
  if (player.hand.length % 3 === 1) {
    const waits = getWaitTilesForBase(player.hand, player);
    return waits.length ? { label: "蠕・■", waits } : null;
  }
  if (player.hand.length % 3 === 2) {
    const waitMap = new Map();
    for (let discardIndex = 0; discardIndex < player.hand.length; discardIndex += 1) {
      const base = player.hand.filter((__, index) => index !== discardIndex);
      for (const wait of getWaitTilesForBase(base, player)) {
        waitMap.set(tileKey(wait), wait);
      }
    }
    const waits = [...waitMap.values()].sort((a, b) => tileOrder(a) - tileOrder(b));
    return waits.length ? { label: "謇鍋煙蠕後・蠕・■", waits } : null;
  }
  return null;
}

function getWaitTilesForBase(baseHand, player) {
  const waits = [];
  for (let i = 0; i < 34; i += 1) {
    const [type, value] = indexTypeValue(i);
    const candidate = { type, value, red: false, id: `wait-${i}` };
    if (evaluateHand([...baseHand, candidate], {
      seat: player.seat,
      tsumo: true,
      winningTile: candidate,
      roundWind: state.roundWind,
      riichi: player.riichi || player.menzen,
      menzen: player.menzen
    }).valid) {
      waits.push(candidate);
    }
  }
  return waits;
}

function sortHands() {
  for (const p of state.players) p.hand.sort((a, b) => tileOrder(a) - tileOrder(b));
}

function addLog(message) {
  state.log.unshift(message);
  state.log = state.log.slice(0, 20);
}

function roundName() {
  return `${winds[state.roundWind]}${state.handNumber + 1}螻`;
}

function render() {
  sortHands();
  els.roundLabel.textContent = roundName();
  els.honbaLabel.textContent = `${state.honba}譛ｬ蝣ｴ`;
  els.riichiBankLabel.textContent = `萓幄ｨ・${state.riichiBank}`;
  els.wallCount.textContent = state.wall.length;
  els.doraIndicators.innerHTML = state.doraIndicators.map((t) => `
    <span class="dora-pair">
      <span class="dora-label">陦ｨ遉ｺ</span>${tileHtml(t, "small")}
      <span class="dora-arrow">竊・/span>
      <span class="dora-label actual">繝峨Λ</span>${tileHtml(nextDora(t), "small dora-tile")}
    </span>
  `).join("");
  els.log.innerHTML = state.log.map((line) => `<div>${escapeHtml(line)}</div>`).join("");
  renderScores();
  renderSeats();
  renderDiscardBoard();
  renderPlayer();
  renderButtons();
}

function renderScores() {
  els.scoreboard.innerHTML = state.players.map((p, i) => `
    <div class="score ${i === state.dealer ? "current" : ""}">
      <div class="score-name"><span>${p.name}</span><span>${winds[(i - state.dealer + 4) % 4]}</span></div>
      <div class="score-points">${Math.round(p.points).toLocaleString()}</div>
      <div>${p.riichi ? "繝ｪ繝ｼ繝・ : "&nbsp;"}</div>
    </div>
  `).join("");
}

function renderSeats() {
  return;
}

function renderDiscardBoard() {
  const seatPanels = [2, 3, 1, 0].map((seat) => renderSeatPanel(seat)).join("");
  const rivers = [2, 3, 1, 0].map((seat) => renderRiverBand(seat)).join("");
  els.discardBoard.innerHTML = `
    <div class="discard-ring">${rivers}</div>
    ${seatPanels}
    <div class="table-center">
      <div class="center-winds">
        <span class="wind-top ${winds[(2 - state.dealer + 4) % 4] === "譚ｱ" ? "east-wind" : ""}">${winds[(2 - state.dealer + 4) % 4]}</span>
        <span class="wind-right ${winds[(1 - state.dealer + 4) % 4] === "譚ｱ" ? "east-wind" : ""}">${winds[(1 - state.dealer + 4) % 4]}</span>
        <span class="wind-bottom ${winds[(0 - state.dealer + 4) % 4] === "譚ｱ" ? "east-wind" : ""}">${winds[(0 - state.dealer + 4) % 4]}</span>
        <span class="wind-left ${winds[(3 - state.dealer + 4) % 4] === "譚ｱ" ? "east-wind" : ""}">${winds[(3 - state.dealer + 4) % 4]}</span>
      </div>
      <div class="center-round">${roundName()}</div>
      <div class="center-counts">
        <span>${state.honba}譛ｬ蝣ｴ</span>
        <span>螻ｱ ${state.wall.length}</span>
        <span>萓幄ｨ・${state.riichiBank}</span>
        <span>繝峨Λ ${state.doraIndicators.map((t) => tileText(nextDora(t))).join("縲・)}</span>
      </div>
    </div>
    ${state.lastWin ? renderWinPanel(state.lastWin) : ""}
  `;
}

function renderRiverBand(seat) {
  const p = state.players[seat];
  const recent = p.discards.slice(-18);
  return `<div class="river-band seat-${seat}">${recent.map((t) => tileHtml(t)).join("")}</div>`;
}

function renderSeatPanel(seat) {
  const p = state.players[seat];
  return `
    <section class="seat-panel seat-${seat} ${seat === 0 ? "player-seat-panel" : ""}">
      <div class="seat-head"><strong>${p.name}</strong></div>
      <div class="seat-rack">
        ${seat === 0 ? "" : `<div class="back-tiles">${Array.from({ length: p.hand.length }, () => `<span class="back-tile"><img class="back-tile-face" src="tiles_ver2/back-gold.png?v=20260424ak" alt=""></span>`).join("")}</div>`}
        ${renderMelds(p)}
      </div>
    </section>
  `;
}

function renderWinPanel(winInfo) {
  return `
    <section class="win-panel" aria-live="polite">
      <div class="win-head">
        <strong>${escapeHtml(winInfo.winner)} ${winInfo.method}</strong>
        <span>${winInfo.han}鄙ｻ${winInfo.fu}隨ｦ</span>
      </div>
      <div class="win-yaku">
        ${winInfo.yaku.map((name) => `<span>${escapeHtml(name)}</span>`).join("")}
      </div>
      ${winInfo.uraIndicators && winInfo.uraIndicators.length ? `
        <div class="win-ura">
          <strong>陬上ラ繝ｩ陦ｨ遉ｺ</strong>
          ${winInfo.uraIndicators.map((t) => tileHtml(t, "small")).join("")}
          <span class="dora-arrow">竊・/span>
          ${winInfo.uraIndicators.map((t) => tileHtml(nextDora(t), "small dora-tile")).join("")}
        </div>
      ` : ""}
      <div class="win-payment">
        <span>謾ｯ謇輔＞ ${escapeHtml(winInfo.payment)}</span>
        ${winInfo.riichiBonus ? `<span>萓幄ｨ・+${winInfo.riichiBonus.toLocaleString()}</span>` : ""}
      </div>
    </section>
  `;
}

function renderPlayer() {
  const player = state.players[0];
  els.turnLabel.textContent = state.gameOver ? "蜊願腰邨ゆｺ・ : state.turn === 0 ? "縺ゅ↑縺溘・謇狗分" : `${state.players[state.turn].name}縺ｮ謇狗分`;
  els.statusLabel.textContent = player.furiten ? "繝輔Μ繝・Φ荳ｭ" : state.awaitingRon ? "繝ｭ繝ｳ縺吶ｋ縺玖ｦ矩√ｋ縺矩∈謚・ : player.riichiPending ? "繝ｪ繝ｼ繝∝ｮ｣險迚後ｒ驕ｸ謚・ : player.riichi && state.waitingForPlayerDiscard ? "繝ｪ繝ｼ繝∝ｾ後・繝・Δ蛻・ｊ縺ｮ縺ｿ" : state.waitingForPlayerDiscard ? "迚後ｒ繧ｯ繝ｪ繝・け縺励※謇鍋煙" : "CPU縺碁ｲ陦御ｸｭ";
  renderWaitLabel();
  els.playerMelds.innerHTML = renderMelds(player);
  els.playerHand.innerHTML = player.hand.map((t) => `
    <button class="tile button-tile ${tileClass(t)} ${t.id === player.drawnId ? "just-drawn" : ""}" data-tile-id="${t.id}" type="button" aria-label="${tileText(t)}" ${isPlayerTileDisabled(t) ? "disabled" : ""}>
      ${tileFaceHtml(t)}
    </button>
  `).join("");
  els.playerHand.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
      if (state.waitingForPlayerDiscard && !state.gameOver) discardTile(0, button.dataset.tileId);
    });
  });
}

function renderWaitLabel() {
  const info = getPlayerWaitInfo();
  if (!info) {
    els.waitLabel.hidden = true;
    els.waitLabel.innerHTML = "";
    return;
  }
  els.waitLabel.hidden = false;
  els.waitLabel.innerHTML = `
    <strong>${info.label}</strong>
    <span class="wait-tiles">${info.waits.map((t) => tileHtml(t, "small wait-tile")).join("")}</span>
  `;
}

function isPlayerTileDisabled(tile) {
  const player = state.players[0];
  if (!state.waitingForPlayerDiscard || state.gameOver) return true;
  if (!player.riichi || player.riichiPending) return false;
  return tile.id !== player.drawnId;
}

function renderButtons() {
  const playerTurn = state.turn === 0 && !state.gameOver;
  const canRiichiNow = playerTurn && state.waitingForPlayerDiscard && !state.players[0].riichi && state.players[0].menzen && state.players[0].points >= 1000 && isTenpai(state.players[0].hand);
  const canTsumoNow = playerTurn && state.waitingForPlayerDiscard && canTsumoPlayer();
  const canRonNow = playerTurn && state.awaitingRon && canRonPlayer(state.lastDiscard);
  const canCallNow = playerTurn && !state.awaitingRon && state.lastCallOpportunity;

  setActionButton(els.drawButton, state.awaitingRon || canCallNow, false);
  setActionButton(els.riichiButton, canRiichiNow, false);
  setActionButton(els.tsumoButton, canTsumoNow, false);
  setActionButton(els.ronButton, canRonNow, false);

  const callButtons = document.querySelectorAll("[data-call-action]");
  callButtons.forEach((button) => {
    const visible = canCallNow && state.lastCallOpportunity.includes(button.dataset.callAction);
    setActionButton(button, visible, false);
  });
}

function tileHtml(t, extra = "") {
  const discardType = t.discardType ? `<span class="discard-mark ${t.discardType}">${t.discardType === "tsumogiri" ? "繝・ : "謇・}</span>` : "";
  return `<span class="tile ${extra} ${tileClass(t)} ${t.riichiDiscard ? "riichi-discard" : ""}" title="${tileText(t)}">${tileFaceHtml(t)}${discardType}</span>`;
}

function tileFaceHtml(t) {
  return `<img class="tile-face image-face" src="${tileImagePath(t)}" alt="${tileText(t)}">`;
}

function tileImagePath(t) {
  if (t.type === "z") return `tiles_ver2/z${t.value}.png?v=20260424ak`;
  const redSuffix = t.red && t.value === 5 ? "r" : "";
  return `tiles_ver2/${t.type}${t.value}${redSuffix}.png?v=20260424ak`;
}

function renderMelds(player) {
  const melds = player.openMelds || [];
  if (!melds.length) return "";
  return `
    <div class="open-melds">
      ${melds.map((meld) => `
        <div class="meld">
          <span class="meld-label">${meld.action}</span>
          ${meld.tiles.map((t, index) => tileHtml(t, `small meld-tile ${index === meld.tiles.length - 1 ? "called-tile" : ""}`)).join("")}
        </div>
      `).join("")}
    </div>
  `;
}

function setActionButton(button, visible, disabled) {
  button.hidden = !visible;
  button.disabled = disabled;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  }[char]));
}

els.riichiButton.addEventListener("click", tryRiichi);
els.tsumoButton.addEventListener("click", tryTsumo);
els.ronButton.addEventListener("click", tryRon);
els.newGameButton.addEventListener("click", newGame);
els.drawButton.addEventListener("click", passRon);
document.querySelectorAll("[data-call-action]").forEach((button) => {
  button.addEventListener("click", () => callMeld(button.dataset.callAction));
});

newGame();

