const DEFAULTS = {
  round: "第24轮",
  player: "阿苏埃",
  team: "浙江",
  crest: "assets/default-crest.png"
};
const VOTE_DEFAULTS = { round: "第21轮", players: ["", "", "", "", ""] };
const RATIO_DEFAULTS = { round: "第25轮", players: ["", "", "", "", ""], percentages: Array(20).fill("") };
const EXPERT_DEFAULTS = {
  rows: [
    { name: "", title: "", avatar: "", target: "", comment: "" },
    { name: "", title: "", avatar: "", target: "", comment: "" },
    { name: "邓波", title: "懂球帝记者", avatar: "assets/expert-dengbo-optimized.jpg", target: "", comment: "" },
    { name: "徐溪男", title: "懂球帝记者", avatar: "assets/expert-xuxinan.jpeg", target: "", comment: "" },
    { name: "懂球帝编辑部", title: "坐落在知春路的神秘组织", avatar: "", target: "", comment: "" }
  ]
};
const THUMBNAIL_ORIGINAL_SOURCE = "assets/thumbnail-original.jpg?v=20260901-1700";
const THUMBNAIL_CLEAN_SOURCE = "assets/thumbnail-title-blank-v2.png?v=20260902-1530";
const RATIO_CLEAN_SOURCE = "assets/vote-ratio-clean-v5.jpg?v=20260902-1416";
const EXPERT_BACKGROUND_SOURCE = "assets/expert-opinions-bg-v2.jpg?v=20260902-1416";
const TEMPLATE_THUMB_SOURCES = {
  "result-slide": "assets/thumb-result-slide.jpg",
  "result-thumbnail": "assets/thumb-result-thumbnail.jpg",
  "vote-slide": "assets/thumb-vote-slide.jpg",
  "vote-thumbnail": "assets/thumb-vote-thumbnail.jpg",
  "result-ratio": "assets/thumb-ratio.jpg",
  "result-expert": "assets/thumb-expert.jpg"
};
const APP_BASE_PATH = new URL(".", window.location.href).pathname.replace(/\/$/, "");

const FALLBACK_CSL_TEAMS = [
  ["50076899", "成都蓉城"], ["50000330", "北京国安"], ["50093933", "青岛西海岸"], ["50122423", "大连英博"],
  ["50000335", "山东泰山"], ["50117905", "云南玉昆"], ["50007190", "上海海港"], ["50122484", "重庆铜梁龙"],
  ["50000334", "上海申花"], ["50000341", "浙江"], ["50053965", "深圳新鹏城"], ["50000339", "河南"],
  ["50016400", "辽宁铁人"], ["50000332", "天津津门虎"], ["50077677", "武汉三镇"], ["50000328", "青岛海牛"]
].map(([team_id, team_name]) => ({ team_id, team_name, team_logo: `assets/csl-logos/${team_id}.png` }));

// The bundled files are verified against the current CSL team IDs. Prefer
// them whenever the live API returns a remote logo URL so a stale CDN cache
// cannot attach the wrong crest to a selected club.
const LOCAL_CSL_LOGO_IDS = new Set(FALLBACK_CSL_TEAMS.map((team) => String(team.team_id)));

function normalizeCslTeamLogo(team) {
  const teamId = String(team?.team_id || "");
  return LOCAL_CSL_LOGO_IDS.has(teamId) ? `assets/csl-logos/${teamId}.png` : (team?.team_logo || "");
}

const state = {
  crestUrl: DEFAULTS.crest,
  history: [],
  historyIndex: -1,
  teams: [],
  selectedTeam: null,
  players: [],
  votePlayers: [],
  voteSelections: [null, null, null, null, null],
  votePlayersPromise: null,
  seasonId: "",
  crestCache: new Map(),
  crestPromise: null,
  selectionVersion: 0,
  crestTeamId: "",
  ratioSelections: [null, null, null, null, null],
  ratioPlayers: [],
  ratioRound: RATIO_DEFAULTS.round,
  ratioPercentages: [...RATIO_DEFAULTS.percentages],
  expertRows: EXPERT_DEFAULTS.rows.map((row) => ({ ...row })),
  hasLiveApi: window.location.hostname.endsWith(".github.io") ? false : null
};

const $ = (selector) => document.querySelector(selector);
const roundInput = $("#roundInput");
const playerInput = $("#playerInput");
const teamInput = $("#teamInput");
const roundCount = $("#roundCount");
const playerCount = $("#playerCount");
const teamCount = $("#teamCount");
const teamSuggestions = $("#teamSuggestions");
const teamLoading = $("#teamLoading");
const teamStatus = $("#teamStatus");
const apiSourceStatus = $("#apiSourceStatus");
const playerSuggestions = $("#playerSuggestions");
const playerStatus = $("#playerStatus");
const crestSourceNote = $("#crestSourceNote");
const posterTitle = $("#posterTitle");
const posterPlayer = $("#posterPlayer");
const posterTeam = $("#posterTeam");
const posterCrest = $("#posterCrest");
const previewHeading = $("#previewHeading");
const thumbnailRound = $("#thumbnailRound");
const thumbnailPlayer = $("#thumbnailPlayer");
const thumbnailBackdrop = $("#thumbnailBackdrop");
const thumbnailStage = $("#thumbnailStage");
const thumbnailArtboard = $("#thumbnailArtboard");
const artboard = $("#artboard");
const stage = $("#previewStage");
const saveStatus = $("#saveStatus");
const toast = $("#toast");
const workspace = $(".workspace");
const controlPanel = $("#controlPanel");
const editorView = $("#editorView");
const placeholderView = $("#placeholderView");
const slidePreviewBlock = $("#slidePreviewBlock");
const thumbnailPreviewArea = $("#thumbnailPreviewArea");
const ratioControls = $("#ratioControls");
const expertControls = $("#expertControls");
const ratioPreviewArea = $("#ratioPreviewArea");
const expertPreviewArea = $("#expertPreviewArea");
const ratioStage = $("#ratioStage");
const expertStage = $("#expertStage");
const templateTitle = $("#templateTitle");
const downloadButton = $("#downloadButton");
const modeButtons = [...document.querySelectorAll(".mode-button")];
const subnavGroups = [...document.querySelectorAll(".subnav-group")];
const subnavButtons = [...document.querySelectorAll(".subnav-button")];
const placeholderTitle = $("#placeholderTitle");
const placeholderCanvasTitle = $("#placeholderCanvasTitle");
const placeholderIndex = $("#placeholderIndex");
const undoButton = $("#undoButton");
const redoButton = $("#redoButton");
const voteControls = $("#voteControls");
const resultControls = $("#resultControls");
const votePlayersSection = $(".vote-players-section");
const voteRoundInput = $("#voteRoundInput");
const voteRoundCount = $("#voteRoundCount");
const votePlayerInputs = [1, 2, 3, 4, 5].map((index) => $(`#votePlayer${index}`));
const votePlayerSuggestions = $("#votePlayerSuggestions");
const votePlayerMenu = $("#votePlayerMenu");
const voteDataStatus = $("#voteDataStatus");
const voteArtboard = $("#voteArtboard");
const voteTemplateBackground = $("#voteTemplateBackground");
const voteSlideTitle = $("#voteSlideTitle");
const voteSlideRound = $("#voteSlideRound");
const voteCandidates = [1, 2, 3, 4, 5].map((index) => $(`.vote-candidate-${index}`));
const voteAvatars = [1, 2, 3, 4, 5].map((index) => $(`#voteAvatar${index}`));
const voteCrests = [1, 2, 3, 4, 5].map((index) => $(`#voteCrest${index}`));
const voteThumbnailArtboard = $("#voteThumbnailArtboard");
const voteThumbnailBackground = $("#voteThumbnailBackground");
const voteThumbnailTitle = $("#voteThumbnailTitle");
const voteThumbnailRound = $("#voteThumbnailRound");
const templateThumb = $("#templateThumb");
const templateMeta = $("#templateMeta");
const thumbnailNotesText = $("#thumbnailNotesText");
const ratioRoundInput = $("#ratioRoundInput");
const ratioRoundCount = $("#ratioRoundCount");
const ratioPlayerInputs = [1, 2, 3, 4, 5].map((index) => $(`#ratioPlayer${index}`));
const ratioPlayerMenu = $("#ratioPlayerMenu");
const ratioDataStatus = $("#ratioDataStatus");
const ratioPercentageInputs = [1, 2, 3, 4, 5].flatMap((index) => [$("#ratioFan" + index), $("#ratioJudge" + index), $("#ratioEditor" + index), $("#ratioTotal" + index)]);
const ratioRoundText = $("#ratioRoundText");
const ratioTitleLabel = $("#ratioTitleLabel");
const ratioAvatars = [1, 2, 3, 4, 5].map((index) => $(`#ratioAvatar${index}`));
const ratioNames = [1, 2, 3, 4, 5].map((index) => $(`#ratioName${index}`));
const ratioTeams = [1, 2, 3, 4, 5].map((index) => $(`#ratioTeam${index}`));
const ratioValueTexts = [1, 2, 3, 4, 5].map((index) => [$("#ratioFanText" + index), $("#ratioJudgeText" + index), $("#ratioEditorText" + index), $("#ratioTotalText" + index)]);
const ratioRows = [1, 2, 3, 4, 5].map((index) => $(`.ratio-row-${index}`));
const ratioBackground = $("#ratioBackground");
const expertBackground = $("#expertBackground");
const expertFieldIds = [1, 2].flatMap((index) => [`expertName${index}`, `expertTitle${index}`, `expertTarget${index}`, `expertAvatar${index}`, `expertComment${index}`]).concat(["expertTarget3", "expertComment3", "expertTarget4", "expertComment4", "expertTarget5", "expertComment5"]);
const expertPreviewAvatars = [1, 2].map((index) => $(`#expertAvatarPreview${index}`));
const expertPreviewNames = [1, 2].map((index) => $(`#expertNamePreview${index}`));
const expertPreviewTitles = [1, 2].map((index) => $(`#expertTitlePreview${index}`));
const expertPreviewTargets = [1, 2, 3, 4, 5].map((index) => $(`#expertTargetPreview${index}`));
const expertPreviewComments = [1, 2, 3, 4, 5].map((index) => $(`#expertCommentPreview${index}`));

const navigationState = { mode: "result", view: "slide" };

function updateNavigation({ mode = navigationState.mode, view = navigationState.view } = {}) {
  navigationState.mode = mode;
  navigationState.view = view;
  const isSpecial = mode === "result" && (view === "ratio" || view === "expert");
  const isVote = mode === "vote";
  modeButtons.forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  subnavGroups.forEach((group) => {
    group.hidden = group.dataset.subnavMode !== mode;
  });
  subnavButtons.forEach((button) => {
    const active = button.dataset.mode === mode && button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  editorView.hidden = isSpecial;
  if (placeholderView) placeholderView.hidden = true;
  ratioPreviewArea.hidden = !isSpecial || view !== "ratio";
  expertPreviewArea.hidden = !isSpecial || view !== "expert";
  controlPanel.hidden = false;
  workspace.classList.toggle("placeholder-active", false);
  downloadButton.hidden = false;
  undoButton.hidden = isVote || isSpecial;
  redoButton.hidden = isVote || isSpecial;
  const typeLabel = mode === "vote" ? "MVP 投票海报" : "MVP 结果海报";
  const viewLabel = view === "thumbnail" ? "缩略图" : view === "ratio" ? "投票比例" : view === "expert" ? "专家意见" : "幻灯";
  templateTitle.textContent = `${typeLabel} · ${viewLabel}`;
  previewHeading.textContent = `${typeLabel} · ${viewLabel}`;
  voteControls.hidden = !isVote;
  resultControls.hidden = isVote || isSpecial;
  ratioControls.hidden = !isSpecial || view !== "ratio";
  expertControls.hidden = !isSpecial || view !== "expert";
  votePlayersSection.hidden = isVote && view === "thumbnail";
  artboard.hidden = isVote;
  voteArtboard.hidden = !isVote;
  thumbnailArtboard.hidden = isVote;
  voteThumbnailArtboard.hidden = !isVote;
  templateThumb.src = TEMPLATE_THUMB_SOURCES[`${mode}-${view}`] || TEMPLATE_THUMB_SOURCES["result-slide"];
  templateMeta.textContent = isSpecial
    ? (view === "ratio" ? "1000 × 1000 px · 版本 01" : "1000 × 1837 px · 版本 01")
    : view === "thumbnail" ? "360 × 270 px · 版本 01" : "1080 × 432 px · 版本 01";
  thumbnailNotesText.textContent = isVote ? "投票缩略图仅修改中超轮次" : "仅替换轮次和球员姓名，字号与版式保持原图不变";
  downloadButton.innerHTML = `<span aria-hidden="true">↓</span> 导出${viewLabel}`;
  slidePreviewBlock.hidden = view !== "slide";
  thumbnailPreviewArea.hidden = view !== "thumbnail";
  if (isVote) updateVoteRound();
  else if (view === "thumbnail") useOriginalThumbnail(getValues());
  else if (view === "ratio" && ratioBackground) ratioBackground.src = RATIO_CLEAN_SOURCE;
  else if (view === "expert") {
    if (expertBackground) expertBackground.src = EXPERT_BACKGROUND_SOURCE;
    expertPreviewArea.querySelectorAll("img[data-src]").forEach((image) => {
      image.src = image.dataset.src;
      image.removeAttribute("data-src");
    });
    // The cards are visible only after the navigation state changes, so fit
    // comments on the next frame when their real dimensions are available.
    window.requestAnimationFrame(fitExpertComments);
  }
  if (isVote || (isSpecial && view === "ratio")) ensureVotePlayers();
  if (isSpecial) {
    if (view === "ratio") resizeSpecialStage(ratioStage, 1000, 1000, "ratioPreviewScale");
    else resizeSpecialStage(expertStage, 1000, 1837, "expertPreviewScale");
    return;
  }
  if (view === "thumbnail") resizeThumbnail();
  else resizeArtboard();
}

function getValues() {
  return {
    round: roundInput.value.trim(),
    player: playerInput.value.trim(),
    team: teamInput.value.trim()
  };
}

function useOriginalThumbnail(values) {
  const isDefault = values.round === DEFAULTS.round && values.player === DEFAULTS.player;
  if (thumbnailBackdrop && navigationState.mode === "result" && navigationState.view === "thumbnail") {
    const source = isDefault ? THUMBNAIL_ORIGINAL_SOURCE : THUMBNAIL_CLEAN_SOURCE;
    if (!thumbnailBackdrop.src.endsWith(source)) thumbnailBackdrop.src = source;
  }
  thumbnailArtboard?.classList.toggle("original-mode", isDefault);
  return isDefault;
}

function updateCount(element, value, max) {
  element.textContent = `${value.length} / ${max}`;
}

function fitPlayerText() {
  const maxWidth = 730;
  let size = 78;
  posterPlayer.style.fontSize = `${size}px`;
  while (posterPlayer.scrollWidth > maxWidth && size > 42) {
    size -= 1;
    posterPlayer.style.fontSize = `${size}px`;
  }
}

function thumbnailFontSize(text, maxWidth = 300) {
  const measureCanvas = document.createElement("canvas");
  const context = measureCanvas.getContext("2d");
  let size = 57;
  while (size > 28) {
    context.font = `900 ${size}px Arial, "PingFang SC", "Microsoft YaHei", sans-serif`;
    if (context.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

function fitThumbnailPlayer() {
  thumbnailPlayer.style.fontSize = `${thumbnailFontSize(thumbnailPlayer.textContent || "")}px`;
}

function updatePreview({ record = true } = {}) {
  const values = getValues();
  posterTitle.textContent = `懂球帝中超${values.round}MVP`;
  posterPlayer.textContent = values.player;
  posterTeam.textContent = values.team;
  const typeLabel = navigationState.mode === "vote" ? "MVP 投票海报" : "MVP 结果海报";
  const viewLabel = navigationState.view === "thumbnail" ? "缩略图" : "幻灯";
  previewHeading.textContent = `${typeLabel} · ${viewLabel}`;
  const activeTeamId = state.selectedTeam ? String(state.selectedTeam.team_id) : "";
  const isDefaultCrest = values.team === DEFAULTS.team && state.crestUrl === DEFAULTS.crest;
  const crestMatchesTeam = isDefaultCrest || (
    Boolean(state.crestUrl) &&
    Boolean(activeTeamId) &&
    state.crestTeamId === activeTeamId &&
    values.team === state.selectedTeam.team_name
  );
  if (crestMatchesTeam) {
    posterCrest.src = state.crestUrl;
    posterCrest.hidden = false;
  } else {
    posterCrest.removeAttribute("src");
    posterCrest.hidden = true;
  }
  thumbnailRound.textContent = `懂球帝中超${values.round}`;
  thumbnailPlayer.textContent = values.player;
  useOriginalThumbnail(values);
  updateCount(roundCount, values.round, 12);
  updateCount(playerCount, values.player, 18);
  updateCount(teamCount, values.team, 12);
  fitPlayerText();
  fitThumbnailPlayer();
  if (record) {
    const snapshot = { ...values, crestUrl: state.crestUrl, crestTeamId: state.crestTeamId };
    state.history = state.history.slice(0, state.historyIndex + 1);
    if (JSON.stringify(state.history[state.history.length - 1]) !== JSON.stringify(snapshot)) state.history.push(snapshot);
    state.historyIndex = state.history.length - 1;
  }
  saveStatus.textContent = "已自动保存 · 刚刚";
}

function applySnapshot(snapshot) {
  roundInput.value = snapshot.round;
  playerInput.value = snapshot.player;
  teamInput.value = snapshot.team;
  state.crestUrl = snapshot.crestUrl || DEFAULTS.crest;
  state.crestTeamId = snapshot.crestTeamId || "";
  state.selectedTeam = state.teams.find((team) => team.team_name === snapshot.team) || null;
  if (state.selectedTeam && state.crestTeamId && String(state.selectedTeam.team_id) !== state.crestTeamId) {
    state.crestUrl = "";
    state.crestTeamId = "";
  }
  $("#crestFileName").textContent = state.selectedTeam ? `${state.selectedTeam.team_name}队徽` : "未选择队徽";
  $("#crestUploadPreview").src = state.crestUrl;
  crestSourceNote.textContent = state.selectedTeam ? "已从中超数据自动加载" : "选择中超球队后自动加载";
  updatePreview({ record: false });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2200);
}

function readImage(file, callback) {
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => callback(reader.result, file.name));
  reader.readAsDataURL(file);
}

async function fetchJson(url, { timeoutMs = 25000 } = {}) {
  const requestUrl = url.startsWith("/api/") ? `${APP_BASE_PATH}${url}` : url;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(requestUrl, { headers: { Accept: "application/json" }, cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error(`请求失败（${response.status}）`);
    return response.json();
  } finally {
    window.clearTimeout(timeout);
  }
}

function resolveAppApiAsset(url) {
  if (!url || typeof url !== "string") return "";
  if (url.startsWith("/api/csl/image?") && state.hasLiveApi === false) {
    try {
      const parsed = new URL(url, window.location.origin);
      const rawTarget = parsed.searchParams.get("url");
      if (rawTarget) return decodeURIComponent(rawTarget);
    } catch (error) {
      // Keep original path if query parsing fails.
    }
  }
  if (!APP_BASE_PATH || !url.startsWith("/api/")) return url;
  return `${APP_BASE_PATH}${url}`;
}

function normalizeCslPlayer(player) {
  return {
    ...player,
    person_logo: resolveAppApiAsset(player.person_logo),
    team_logo: normalizeCslTeamLogo(player)
  };
}

function normalizePlayerName(value) {
  return value.trim().toLowerCase().replace(/\s+/g, "").replace(/[（(]u?21[)）]/gi, "");
}

function findVotePlayer(value) {
  const normalized = normalizePlayerName(value);
  if (!normalized) return null;
  return state.votePlayers.find((player) => normalizePlayerName(player.person_name) === normalized) || null;
}

function populateVotePlayerSuggestions(players) {
  const seen = new Set();
  votePlayerSuggestions.replaceChildren();
  players.forEach((player) => {
    if (seen.has(player.person_name)) return;
    seen.add(player.person_name);
    const option = document.createElement("option");
    option.value = player.person_name;
    option.label = player.team_name ? `${player.team_name} · ${player.position}` : player.position;
    votePlayerSuggestions.appendChild(option);
  });
}

function updateVoteStatus() {
  if (!state.votePlayers.length) return;
  const matched = state.voteSelections.filter(Boolean).length;
  voteDataStatus.textContent = `已同步 ${state.votePlayers.length} 名中超球员 · 已匹配 ${matched} / 5`;
}

function updateVoteCandidate(index) {
  const input = votePlayerInputs[index];
  const field = input.closest(".vote-player-field");
  const player = findVotePlayer(input.value);
  state.voteSelections[index] = player;
  field.classList.toggle("matched", Boolean(player));
  field.classList.toggle("not-found", Boolean(input.value.trim() && state.votePlayers.length && !player));
  voteCandidates[index].hidden = !player;
  if (player) {
    if (player.person_logo) {
      voteAvatars[index].hidden = false;
      voteAvatars[index].fetchPriority = "high";
      voteAvatars[index].src = player.person_logo;
    } else {
      voteAvatars[index].hidden = true;
      voteAvatars[index].removeAttribute("src");
    }
    voteCrests[index].src = player.team_logo;
    const selectedPlayer = player;
    getCircularCrest(player.team_logo).then((normalized) => {
      if (state.voteSelections[index] === selectedPlayer) voteCrests[index].src = normalized;
    });
  } else {
    voteAvatars[index].removeAttribute("src");
    voteCrests[index].removeAttribute("src");
  }
  updateVoteStatus();
  saveStatus.textContent = "已自动保存 · 刚刚";
}

function updateVoteRound() {
  const round = voteRoundInput.value.trim();
  const digits = round.match(/\d+/)?.[0] || round;
  const changed = digits !== "21";
  const slideSource = changed ? "assets/vote-slide-title-blank-v8.jpg?v=20260902-1605" : "assets/vote-slide-blank-no-crest-base.jpg";
  const thumbnailSource = changed ? "assets/vote-thumbnail-title-blank-v6.jpg?v=20260902-1605" : "assets/vote-thumbnail-template.jpg";
  if (navigationState.mode === "vote" && navigationState.view === "slide" && voteTemplateBackground && !voteTemplateBackground.src.endsWith(slideSource)) {
    voteTemplateBackground.src = slideSource;
  }
  if (navigationState.mode === "vote" && navigationState.view === "thumbnail" && voteThumbnailBackground && !voteThumbnailBackground.src.endsWith(thumbnailSource)) {
    voteThumbnailBackground.src = thumbnailSource;
  }
  voteSlideTitle.hidden = !changed;
  voteSlideRound.textContent = digits;
  voteThumbnailTitle.hidden = !changed;
  voteThumbnailRound.textContent = digits;
  updateCount(voteRoundCount, round, 12);
  saveStatus.textContent = "已自动保存 · 刚刚";
}

function formatRatioValue(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return /%$/.test(text) ? text : `${text}%`;
}

function updateRatioRound() {
  state.ratioRound = ratioRoundInput.value.trim();
  ratioRoundText.textContent = ratioTitleText(state.ratioRound);
  if (ratioTitleLabel) ratioTitleLabel.textContent = "投票比例";
  fitRatioRoundText();
  updateCount(ratioRoundCount, state.ratioRound, 12);
  saveStatus.textContent = "已自动保存 · 刚刚";
}

function ratioTitleText(round) {
  return `懂球帝2026中超${round || "第25轮"}MVP评选`;
}

function ratioRoundFontSize(text, maxWidth = 640) {
  const measureCanvas = document.createElement("canvas");
  const context = measureCanvas.getContext("2d");
  let size = 42;
  while (size > 24) {
    context.font = `800 ${size}px "PingFang SC", "Hiragino Sans GB", "STHeiti", "Microsoft YaHei", sans-serif`;
    if (context.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

function fitRatioRoundText() {
  if (ratioRoundText) ratioRoundText.style.fontSize = `${ratioRoundFontSize(ratioRoundText.textContent || ratioTitleText())}px`;
}

function updateRatioPlayer(index) {
  const input = ratioPlayerInputs[index];
  const field = input.closest(".vote-player-field");
  const player = findVotePlayer(input.value);
  state.ratioSelections[index] = player;
  field.classList.toggle("matched", Boolean(player));
  field.classList.toggle("not-found", Boolean(input.value.trim() && state.votePlayers.length && !player));
  ratioRows[index].classList.toggle("has-player", Boolean(player));
  if (player) {
    if (player.person_logo) {
      ratioAvatars[index].hidden = false;
      ratioAvatars[index].fetchPriority = "high";
      ratioAvatars[index].src = player.person_logo;
    } else {
      ratioAvatars[index].hidden = true;
      ratioAvatars[index].removeAttribute("src");
    }
    ratioNames[index].textContent = player.person_name;
    ratioTeams[index].textContent = player.team_name || "";
    fitRatioPlayerName(index);
  } else {
    ratioAvatars[index].hidden = true;
    ratioAvatars[index].removeAttribute("src");
    ratioNames[index].textContent = "";
    ratioTeams[index].textContent = "";
    ratioNames[index].style.fontSize = "";
  }
  if (ratioDataStatus && state.votePlayers.length) {
    ratioDataStatus.textContent = `已同步 ${state.votePlayers.length} 名中超球员 · 已匹配 ${state.ratioSelections.filter(Boolean).length} / 5`;
  }
  saveStatus.textContent = "已自动保存 · 刚刚";
}

const RATIO_PLAYER_NAME_BASE_SIZE = 27;
const RATIO_PLAYER_NAME_MIN_SIZE = 14;
const RATIO_PLAYER_NAME_MAX_WIDTH = 208;

function fitRatioPlayerName(index) {
  const element = ratioNames[index];
  if (!element) return;
  const maxWidth = RATIO_PLAYER_NAME_MAX_WIDTH;
  element.style.width = `${maxWidth}px`;
  element.style.maxWidth = `${maxWidth}px`;
  element.style.textOverflow = "clip";
  element.style.fontSize = `${RATIO_PLAYER_NAME_BASE_SIZE}px`;
  for (let size = RATIO_PLAYER_NAME_BASE_SIZE; size >= RATIO_PLAYER_NAME_MIN_SIZE; size -= 0.5) {
    element.style.fontSize = `${size}px`;
    if (element.scrollWidth <= maxWidth + 1) return;
  }
  // Keep the hard boundary even for unusually long imported names.
  element.style.fontSize = `${RATIO_PLAYER_NAME_MIN_SIZE}px`;
}

function updateRatioValues() {
  state.ratioPercentages = ratioPercentageInputs.map((input) => input.value.trim());
  for (let row = 0; row < 5; row += 1) {
    const values = state.ratioPercentages.slice(row * 4, row * 4 + 4);
    ratioValueTexts[row].forEach((element, index) => { element.textContent = formatRatioValue(values[index]); });
  }
  saveStatus.textContent = "已自动保存 · 刚刚";
}

function getExpertAvatar(rowIndex) {
  return state.expertRows[rowIndex]?.avatar || "";
}

function updateExpertPreview() {
  for (let index = 0; index < 5; index += 1) {
    const row = state.expertRows[index];
    if (index < 2) {
      const previewCard = expertPreviewNames[index].closest(".expert-card");
      previewCard.classList.toggle("has-meta", Boolean(row.name || row.title));
      expertPreviewNames[index].textContent = row.name;
      expertPreviewTitles[index].textContent = row.title;
      expertPreviewTargets[index].textContent = row.target;
      expertPreviewComments[index].textContent = row.comment;
      if (row.avatar) { expertPreviewAvatars[index].hidden = false; expertPreviewAvatars[index].src = row.avatar; }
      else { expertPreviewAvatars[index].hidden = true; expertPreviewAvatars[index].removeAttribute("src"); }
    } else {
      expertPreviewTargets[index].textContent = row.target;
      expertPreviewComments[index].textContent = row.comment;
    }
  }
  fitExpertComments();
  saveStatus.textContent = "已自动保存 · 刚刚";
}

const EXPERT_COMMENT_BASE_SIZE = 26;
const EXPERT_COMMENT_MIN_SIZE = 12;
const EXPERT_COMMENT_LINE_HEIGHT = 1.4;
const EXPERT_COMMENT_TOP = 176;
const EXPERT_COMMENT_HEIGHT = 100;

function fitExpertComment(element) {
  const card = element?.closest(".expert-card");
  if (!card || !card.clientHeight) return;
  const availableHeight = EXPERT_COMMENT_HEIGHT;
  element.style.height = `${availableHeight}px`;
  element.style.lineHeight = `${EXPERT_COMMENT_BASE_SIZE * EXPERT_COMMENT_LINE_HEIGHT}px`;
  element.style.fontSize = `${EXPERT_COMMENT_BASE_SIZE}px`;
  // Reduce the type until the browser's actual line wrapping fits the card.
  for (let size = EXPERT_COMMENT_BASE_SIZE; size >= EXPERT_COMMENT_MIN_SIZE; size -= 0.5) {
    element.style.fontSize = `${size}px`;
    element.style.lineHeight = `${size * EXPERT_COMMENT_LINE_HEIGHT}px`;
    if (element.scrollHeight <= availableHeight + 1) return;
  }
  // Extremely long copy is clipped inside the reserved area instead of
  // painting over the next card. The normal case fits before reaching this.
}

function fitExpertComments() {
  expertPreviewComments.forEach((element) => fitExpertComment(element));
}

function syncExpertControlsFromState() {
  [1, 2].forEach((index) => {
    const row = state.expertRows[index - 1];
    document.getElementById(`expertName${index}`).value = row.name;
    document.getElementById(`expertTitle${index}`).value = row.title;
    document.getElementById(`expertTarget${index}`).value = row.target;
    document.getElementById(`expertComment${index}`).value = row.comment;
    document.getElementById(`expertAvatar${index}`).value = "";
  });
  [3, 4, 5].forEach((index) => {
    document.getElementById(`expertTarget${index}`).value = state.expertRows[index - 1].target;
    document.getElementById(`expertComment${index}`).value = state.expertRows[index - 1].comment;
  });
}

function renderRatioPlayerMenu(index) {
  const input = ratioPlayerInputs[index];
  if (!input || !state.votePlayers.length || document.activeElement !== input) {
    ratioPlayerMenu.hidden = true;
    ratioPlayerMenu.replaceChildren();
    return;
  }
  const keyword = normalizePlayerName(input.value);
  const matches = state.votePlayers
    .filter((player) => !keyword || normalizePlayerName(player.person_name).includes(keyword) || normalizePlayerName(player.person_en_name || "").includes(keyword))
    .slice(0, 8);
  ratioPlayerMenu.replaceChildren();
  matches.forEach((player) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "vote-player-option";
    option.setAttribute("role", "option");
    const avatarWrap = document.createElement("span");
    avatarWrap.className = "vote-player-option-avatar";
    avatarWrap.textContent = player.person_name.slice(0, 1);
    const copy = document.createElement("span"); copy.className = "vote-player-option-copy";
    const name = document.createElement("strong"); name.textContent = player.person_name;
    const detail = document.createElement("small"); detail.textContent = [player.team_name, player.position].filter(Boolean).join(" · ");
    copy.append(name, detail);
    option.append(avatarWrap, copy);
    option.addEventListener("mousedown", (event) => event.preventDefault());
    option.addEventListener("click", () => {
      input.value = player.person_name;
      updateRatioPlayer(index);
      ratioPlayerMenu.hidden = true;
      ratioPlayerMenu.replaceChildren();
      input.focus();
    });
    ratioPlayerMenu.appendChild(option);
  });
  if (!matches.length) { ratioPlayerMenu.hidden = true; return; }
  const rect = input.getBoundingClientRect();
  ratioPlayerMenu.style.left = `${Math.round(rect.left)}px`;
  ratioPlayerMenu.style.top = `${Math.round(rect.bottom + 5)}px`;
  ratioPlayerMenu.style.width = `${Math.max(260, Math.round(rect.width))}px`;
  ratioPlayerMenu.hidden = false;
}

function closeVotePlayerMenu() {
  votePlayerMenu.hidden = true;
  votePlayerMenu.replaceChildren();
}

function renderVotePlayerMenu(index) {
  const input = votePlayerInputs[index];
  if (!input || !state.votePlayers.length || document.activeElement !== input) {
    closeVotePlayerMenu();
    return;
  }
  const keyword = normalizePlayerName(input.value);
  const matches = state.votePlayers
    .filter((player) => !keyword || normalizePlayerName(player.person_name).includes(keyword) || normalizePlayerName(player.person_en_name || "").includes(keyword))
    .slice(0, 8);
  votePlayerMenu.replaceChildren();
  matches.forEach((player) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "vote-player-option";
    option.setAttribute("role", "option");
    const avatarWrap = document.createElement("span");
    avatarWrap.className = "vote-player-option-avatar";
    avatarWrap.textContent = player.person_name.slice(0, 1);
    const copy = document.createElement("span");
    copy.className = "vote-player-option-copy";
    const name = document.createElement("strong");
    name.textContent = player.person_name;
    const detail = document.createElement("small");
    detail.textContent = [player.team_name, player.position].filter(Boolean).join(" · ");
    copy.append(name, detail);
    option.append(avatarWrap, copy);
    option.addEventListener("mousedown", (event) => event.preventDefault());
    option.addEventListener("click", () => {
      input.value = player.person_name;
      updateVoteCandidate(index);
      closeVotePlayerMenu();
      input.focus();
    });
    votePlayerMenu.appendChild(option);
  });
  if (!matches.length) {
    closeVotePlayerMenu();
    return;
  }
  const rect = input.getBoundingClientRect();
  votePlayerMenu.style.left = `${Math.round(rect.left)}px`;
  votePlayerMenu.style.top = `${Math.round(rect.bottom + 5)}px`;
  votePlayerMenu.style.width = `${Math.max(260, Math.round(rect.width))}px`;
  votePlayerMenu.hidden = false;
}

async function ensureVotePlayers() {
  if (state.votePlayers.length) return state.votePlayers;
  if (state.votePlayersPromise) return state.votePlayersPromise;
  voteDataStatus.textContent = "正在同步中超球员数据…";
  const seasonQuery = `?season_id=${encodeURIComponent(state.seasonId || "26322")}`;
  // Load the bundled roster first so search is ready without waiting on the upstream service.
  state.votePlayersPromise = fetchJson("assets/csl-players.json?v=20260911-1415", { timeoutMs: 8000 })
    .catch(() => fetchJson(`/api/csl/players${seasonQuery}`, { timeoutMs: 15000 }))
    .then((payload) => {
      state.votePlayers = Array.isArray(payload.players)
        ? payload.players.map(normalizeCslPlayer)
        : [];
      if (!state.votePlayers.length) throw new Error("球员列表为空");
      populateVotePlayerSuggestions(state.votePlayers);
      votePlayerInputs.forEach((_, index) => updateVoteCandidate(index));
      ratioPlayerInputs.forEach((_, index) => updateRatioPlayer(index));
      updateVoteStatus();
      if (ratioDataStatus) ratioDataStatus.textContent = `已同步 ${state.votePlayers.length} 名中超球员 · 已匹配 ${state.ratioSelections.filter(Boolean).length} / 5`;
      const activeIndex = votePlayerInputs.findIndex((input) => document.activeElement === input);
      if (activeIndex >= 0) renderVotePlayerMenu(activeIndex);
      const ratioActiveIndex = ratioPlayerInputs.findIndex((input) => document.activeElement === input);
      if (ratioActiveIndex >= 0) renderRatioPlayerMenu(ratioActiveIndex);
      return state.votePlayers;
    })
    .catch(() => {
      voteDataStatus.textContent = "球员数据暂时无法加载，请稍后重试";
      if (ratioDataStatus) ratioDataStatus.textContent = "球员数据暂时无法加载，请稍后重试";
      state.votePlayersPromise = null;
      return [];
    });
  return state.votePlayersPromise;
}

function closeTeamSuggestions() {
  teamSuggestions.hidden = true;
  teamInput.setAttribute("aria-expanded", "false");
}

function renderTeamSuggestions(query = "") {
  const keyword = query.trim().toLowerCase();
  const matches = state.teams
    .filter((team) => !keyword || team.team_name.toLowerCase().includes(keyword))
    .sort((a, b) => {
      const aStarts = keyword && a.team_name.toLowerCase().startsWith(keyword);
      const bStarts = keyword && b.team_name.toLowerCase().startsWith(keyword);
      return Number(bStarts) - Number(aStarts) || a.team_name.localeCompare(b.team_name, "zh-CN");
    })
    .slice(0, 8);
  teamSuggestions.replaceChildren();
  matches.forEach((team) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "team-suggestion";
    option.setAttribute("role", "option");
    option.innerHTML = `<img src="${team.team_logo}" alt="" /><span>${team.team_name}</span><small>中超</small>`;
    option.addEventListener("click", () => selectTeam(team));
    teamSuggestions.appendChild(option);
  });
  const shouldShow = Boolean(state.teams.length && matches.length && document.activeElement === teamInput);
  teamSuggestions.hidden = !shouldShow;
  teamInput.setAttribute("aria-expanded", String(shouldShow));
}

function populatePlayerSuggestions(players) {
  playerSuggestions.replaceChildren();
  players.forEach((player) => {
    const option = document.createElement("option");
    option.value = player.person_name;
    if (player.person_en_name) option.label = player.person_en_name;
    playerSuggestions.appendChild(option);
  });
}

function updatePlayerStatus() {
  const player = state.players.find((item) => item.person_name === playerInput.value.trim());
  if (!player) {
    playerStatus.textContent = "";
    return;
  }
  playerStatus.textContent = player.person_en_name ? `${player.position} · ${player.person_en_name}` : `${player.position} · 已匹配中超球员`;
}

async function loadTeamPlayers(team) {
  teamStatus.textContent = `正在读取 ${team.team_name} 阵容…`;
  if (state.hasLiveApi !== false) {
    try {
      const payload = await fetchJson(`/api/csl/team/${encodeURIComponent(team.team_id)}/members`);
      const players = Array.isArray(payload.players) ? payload.players : [];
      if (state.selectedTeam?.team_id !== team.team_id) return;
      state.players = players.map(normalizeCslPlayer);
      populatePlayerSuggestions(state.players);
      updatePlayerStatus();
      teamStatus.textContent = players.length ? `已加载 ${players.length} 名球员，可从姓名框选择` : "已连接中超数据，暂无球员列表";
      return;
    } catch (error) {
      // Fall back to bundled player roster when live API is unavailable.
    }
  }
  try {
    const allPlayers = await ensureVotePlayers();
    if (state.selectedTeam?.team_id !== team.team_id) return;
    const players = allPlayers.filter(
      (item) => String(item.team_id) === String(team.team_id) || item.team_name === team.team_name
    );
    state.players = players;
    populatePlayerSuggestions(state.players);
    updatePlayerStatus();
    teamStatus.textContent = players.length ? `已加载 ${players.length} 名球员，可从姓名框选择` : "球队已匹配，暂无球员列表";
  } catch (error) {
    teamStatus.textContent = "球队已匹配，阵容暂时无法加载";
  }
}

async function selectTeam(team, { silent = false } = {}) {
  const selectionVersion = ++state.selectionVersion;
  state.selectedTeam = team;
  teamInput.value = team.team_name;
  closeTeamSuggestions();
  teamStatus.textContent = `已匹配：${team.team_name} · 中超`;
  $("#crestFileName").textContent = `${team.team_name}队徽`;
  crestSourceNote.textContent = "已从中超球队数据加载";
  state.crestUrl = "";
  state.crestTeamId = "";
  $("#crestUploadPreview").removeAttribute("src");
  posterCrest.removeAttribute("src");
  posterCrest.hidden = true;
  const crestPromise = getCircularCrest(team.team_logo);
  state.crestPromise = crestPromise;
  try {
    const normalized = await crestPromise;
    if (selectionVersion !== state.selectionVersion || state.selectedTeam?.team_id !== team.team_id) return;
    state.crestUrl = normalized;
    state.crestTeamId = String(team.team_id);
    $("#crestUploadPreview").src = normalized;
    posterCrest.src = normalized;
    updatePreview({ record: !silent });
  } catch (error) {
    // Keep the proxied source as a visual fallback when a remote crest is malformed.
  }
  loadTeamPlayers(team);
}

async function getCircularCrest(source) {
  if (!source) return source;
  const cached = state.crestCache.get(source);
  if (cached) return cached;
  try {
    const normalized = await makeCircularCrest(source);
    state.crestCache.set(source, normalized);
    return normalized;
  } catch (error) {
    const fallback = await makePaddedCrest(source);
    state.crestCache.set(source, fallback);
    return fallback;
  }
}

async function makePaddedCrest(source) {
  const image = await loadImage(source);
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const margin = 24;
  const scale = Math.min((size - margin * 2) / image.width, (size - margin * 2) / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
  ctx.restore();
  return canvas.toDataURL("image/png");
}

async function loadCslData() {
  teamLoading.classList.add("active");
  apiSourceStatus.textContent = "中超球队数据同步中";
  if (state.hasLiveApi !== false) {
    try {
      const competitionPayload = await fetchJson("/api/csl/competition", { timeoutMs: 8000 });
      const competition = competitionPayload.competition;
      state.hasLiveApi = true;
      state.seasonId = competition.season_id;
      const teamsPayload = await fetchJson(`/api/csl/teams?season_id=${encodeURIComponent(state.seasonId)}`, { timeoutMs: 8000 });
      state.teams = Array.isArray(teamsPayload.teams) ? teamsPayload.teams : [];
      applyTeamData(state.teams, `中超 ${competition.season_title || "当前赛季"} · 已同步 ${state.teams.length} 队`);
      return;
    } catch (error) {
      state.hasLiveApi = false;
    }
  }
  try {
    const fallback = await fetchJson("assets/csl-teams.json");
    state.seasonId = fallback.competition?.season_id || "26322";
    applyTeamData(fallback.teams, `中超 ${fallback.competition?.season_title || "当前赛季"} · 已同步 ${fallback.teams?.length || 0} 队`);
  } catch (fallbackError) {
    state.seasonId = "26322";
    applyTeamData(FALLBACK_CSL_TEAMS, `中超 2026 · 内置缓存 ${FALLBACK_CSL_TEAMS.length} 队`);
    teamStatus.textContent = "已使用内置中超球队数据，输入名称即可选择队徽";
  }
}

function applyTeamData(teams, sourceLabel) {
  state.teams = (teams || []).map((team) => {
    const teamId = String(team.team_id);
    return {
      ...team,
      team_id: teamId,
      team_name: String(team.team_name),
      team_logo: normalizeCslTeamLogo({ ...team, team_id: teamId })
    };
  });
  teamLoading.classList.remove("active");
  apiSourceStatus.textContent = sourceLabel;
  const initialTeam = state.teams.find((team) => team.team_name === teamInput.value.trim());
  if (initialTeam) {
    selectTeam(initialTeam, { silent: true });
  } else if (document.activeElement === teamInput) {
    // Data may finish loading while the user is already typing. Refresh the
    // visible matches so the correct crest can be selected immediately.
    renderTeamSuggestions(teamInput.value);
  }
}

async function makeCircularCrest(source) {
  const image = await loadImage(source);
  const analysisSize = 512;
  const analysis = document.createElement("canvas");
  const analysisScale = Math.min(analysisSize / image.width, analysisSize / image.height, 1);
  const sourceWidth = Math.max(1, Math.round(image.width * analysisScale));
  const sourceHeight = Math.max(1, Math.round(image.height * analysisScale));
  analysis.width = sourceWidth;
  analysis.height = sourceHeight;
  const analysisContext = analysis.getContext("2d", { willReadFrequently: true });
  analysisContext.drawImage(image, 0, 0, sourceWidth, sourceHeight);
  const pixels = analysisContext.getImageData(0, 0, sourceWidth, sourceHeight).data;

  // Use the corner color as the backdrop estimate, then locate the distinct crest artwork.
  const cornerPoints = [[0, 0], [sourceWidth - 1, 0], [0, sourceHeight - 1], [sourceWidth - 1, sourceHeight - 1]];
  const background = cornerPoints.reduce((sum, [x, y]) => {
    const index = (y * sourceWidth + x) * 4;
    return [sum[0] + pixels[index], sum[1] + pixels[index + 1], sum[2] + pixels[index + 2]];
  }, [0, 0, 0]).map((value) => value / cornerPoints.length);
  const pixelCount = sourceWidth * sourceHeight;
  const backgroundPixels = new Uint8Array(pixelCount);
  for (let y = 0; y < sourceHeight; y++) {
    for (let x = 0; x < sourceWidth; x++) {
      const index = (y * sourceWidth + x) * 4;
      const alpha = pixels[index + 3];
      const distance = Math.hypot(pixels[index] - background[0], pixels[index + 1] - background[1], pixels[index + 2] - background[2]);
      if (alpha <= 24 || distance < 42) backgroundPixels[y * sourceWidth + x] = 1;
    }
  }

  // Flood-fill background from the edges. Enclosed color inside a crest ring is kept.
  const connectedBackground = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let queueHead = 0;
  let queueTail = 0;
  const addBackground = (index) => {
    if (!backgroundPixels[index] || connectedBackground[index]) return;
    connectedBackground[index] = 1;
    queue[queueTail++] = index;
  };
  for (let x = 0; x < sourceWidth; x++) {
    addBackground(x);
    addBackground((sourceHeight - 1) * sourceWidth + x);
  }
  for (let y = 0; y < sourceHeight; y++) {
    addBackground(y * sourceWidth);
    addBackground(y * sourceWidth + sourceWidth - 1);
  }
  while (queueHead < queueTail) {
    const index = queue[queueHead++];
    const x = index % sourceWidth;
    const y = Math.floor(index / sourceWidth);
    if (x > 0) addBackground(index - 1);
    if (x < sourceWidth - 1) addBackground(index + 1);
    if (y > 0) addBackground(index - sourceWidth);
    if (y < sourceHeight - 1) addBackground(index + sourceWidth);
  }

  const foreground = new Uint8Array(pixelCount);
  let cutoutMask = foreground;
  let bounds = { minX: sourceWidth, minY: sourceHeight, maxX: 0, maxY: 0 };
  let foregroundCount = 0;
  for (let y = 0; y < sourceHeight; y++) {
    for (let x = 0; x < sourceWidth; x++) {
      const index = y * sourceWidth + x;
      const keep = !connectedBackground[index] && pixels[index * 4 + 3] > 24;
      if (!keep) continue;
      foreground[index] = 255;
      foregroundCount++;
      bounds.minX = Math.min(bounds.minX, x);
      bounds.minY = Math.min(bounds.minY, y);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.maxY = Math.max(bounds.maxY, y);
    }
  }
  const fullImageBounds = { minX: 0, minY: 0, maxX: sourceWidth, maxY: sourceHeight };
  // Prefer the largest foreground component so page edges or unrelated marks do not expand the crop.
  let componentBounds = null;
  let componentArea = 0;
  const visited = new Uint8Array(pixelCount);
  const componentQueue = new Int32Array(pixelCount);
  for (let start = 0; start < pixelCount; start++) {
    if (!foreground[start] || visited[start]) continue;
    let head = 0;
    let tail = 0;
    let area = 0;
    let minX = sourceWidth;
    let minY = sourceHeight;
    let maxX = 0;
    let maxY = 0;
    visited[start] = 1;
    componentQueue[tail++] = start;
    while (head < tail) {
      const index = componentQueue[head++];
      const x = index % sourceWidth;
      const y = Math.floor(index / sourceWidth);
      area++;
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      const neighbors = [index - 1, index + 1, index - sourceWidth, index + sourceWidth];
      for (const neighbor of neighbors) {
        if (neighbor < 0 || neighbor >= pixelCount || visited[neighbor] || !foreground[neighbor]) continue;
        const neighborX = neighbor % sourceWidth;
        if (Math.abs(neighborX - x) > 1) continue;
        visited[neighbor] = 1;
        componentQueue[tail++] = neighbor;
      }
    }
    if (area > componentArea) {
      componentArea = area;
      componentBounds = { minX, minY, maxX, maxY };
    }
  }
  if (componentBounds && componentArea >= 8) bounds = componentBounds;
  if (foregroundCount < 8 || bounds.maxX <= bounds.minX || bounds.maxY <= bounds.minY || foregroundCount > pixelCount * 0.78) {
    bounds = fullImageBounds;
    foreground.fill(255);
  }

  // When the upload contains a colored rectangular panel, locate the crest inside that panel.
  const panelWidth = bounds.maxX - bounds.minX;
  const panelHeight = bounds.maxY - bounds.minY;
  if (panelWidth > 24 && panelHeight > 16 && panelWidth / panelHeight > 1.3) {
    const insetX = Math.max(1, Math.round(panelWidth * 0.16));
    const insetY = Math.max(1, Math.round(panelHeight * 0.16));
    const panelSamples = [
      [bounds.minX + insetX, bounds.minY + insetY],
      [bounds.maxX - insetX, bounds.minY + insetY],
      [bounds.minX + insetX, bounds.maxY - insetY],
      [bounds.maxX - insetX, bounds.maxY - insetY]
    ].map(([x, y]) => {
      const index = (y * sourceWidth + x) * 4;
      return [pixels[index], pixels[index + 1], pixels[index + 2]];
    });
    const panelBackground = panelSamples.reduce((sum, sample) => [sum[0] + sample[0], sum[1] + sample[1], sum[2] + sample[2]], [0, 0, 0]).map((value) => value / panelSamples.length);
    const innerMask = new Uint8Array(pixelCount);
    let innerCount = 0;
    let innerBounds = { minX: sourceWidth, minY: sourceHeight, maxX: 0, maxY: 0 };
    for (let y = bounds.minY; y <= bounds.maxY; y++) {
      for (let x = bounds.minX; x <= bounds.maxX; x++) {
        const index = y * sourceWidth + x;
        const pixelIndex = index * 4;
        const distance = Math.hypot(pixels[pixelIndex] - panelBackground[0], pixels[pixelIndex + 1] - panelBackground[1], pixels[pixelIndex + 2] - panelBackground[2]);
        if (distance < 30) continue;
        innerMask[index] = 255;
        innerCount++;
        innerBounds.minX = Math.min(innerBounds.minX, x); innerBounds.minY = Math.min(innerBounds.minY, y);
        innerBounds.maxX = Math.max(innerBounds.maxX, x); innerBounds.maxY = Math.max(innerBounds.maxY, y);
      }
    }
    if (innerCount > 8 && innerBounds.maxX > innerBounds.minX && innerBounds.maxY > innerBounds.minY) {
      bounds = innerBounds;
      // Keep the foreground mask so an outer rectangular panel is not carried
      // into the circular crest asset.
      cutoutMask = foreground;
    }
  }
  const detected = bounds || fullImageBounds;
  const size = 256;
  const detectedWidth = Math.max(1, detected.maxX - detected.minX);
  const detectedHeight = Math.max(1, detected.maxY - detected.minY);
  // Fit the complete crest inside the output circle. The previous radius-based
  // crop could clip tall shield marks at the top/bottom edges.
  const padding = 0.82;
  const fitScale = Math.min(
    (size - 16) * padding / detectedWidth,
    (size - 16) * padding / detectedHeight
  );
  const centerX = (detected.minX + detected.maxX) / 2;
  const centerY = (detected.minY + detected.maxY) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  ctx.clip();
  const ratio = fitScale;
  const drawX = size / 2 - centerX * ratio;
  const drawY = size / 2 - centerY * ratio;
  const drawWidth = image.width * analysisScale * ratio;
  const drawHeight = image.height * analysisScale * ratio;
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = sourceWidth;
  maskCanvas.height = sourceHeight;
  const maskContext = maskCanvas.getContext("2d");
  const maskImage = maskContext.createImageData(sourceWidth, sourceHeight);
  for (let index = 0; index < pixelCount; index++) maskImage.data[index * 4 + 3] = cutoutMask[index];
  maskContext.putImageData(maskImage, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(maskCanvas, drawX, drawY, drawWidth, drawHeight);
  ctx.restore();
  return canvas.toDataURL("image/png");
}

function resizeArtboard() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  if (!width || !height) return;
  const scale = Math.min(width / 1080, height / 432);
  artboard.style.transform = `scale(${scale})`;
  voteArtboard.style.transform = `scale(${scale})`;
  $("#previewScale").textContent = `${Math.round(scale * 100)}%`;
  resizeThumbnail();
}

function resizeThumbnail() {
  if (!thumbnailStage || !thumbnailArtboard) return;
  const scale = Math.min(thumbnailStage.clientWidth / 360, thumbnailStage.clientHeight / 270);
  if (!scale) return;
  thumbnailArtboard.style.transform = `scale(${scale})`;
  voteThumbnailArtboard.style.transform = `scale(${scale})`;
  if (navigationState.view === "thumbnail") $("#previewScale").textContent = `${Math.round(scale * 100)}%`;
}

function resizeSpecialStage(element, width, height, scaleId) {
  if (!element) return;
  const host = element.parentElement;
  const availableWidth = host?.clientWidth || element.clientWidth;
  const scale = Math.min(availableWidth / width, 1);
  element.style.transform = `scale(${scale})`;
  element.style.marginBottom = `${Math.round(height * scale - height)}px`;
  const label = document.getElementById(scaleId);
  if (label) label.textContent = `${Math.round(scale * 100)}%`;
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (/^https?:/i.test(source) && !source.startsWith(window.location.origin)) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("无法生成图片数据")), type, quality);
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

function drawText(ctx, text, x, baseline, font, color, align = "left", shadow = true) {
  ctx.save();
  ctx.font = font; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  if (shadow) { ctx.shadowColor = "rgba(18,64,109,.4)"; ctx.shadowBlur = 7; ctx.shadowOffsetY = 4; }
  ctx.fillStyle = color; ctx.fillText(text, x, baseline); ctx.restore();
}

function drawCenteredTeam(ctx, team, crest) {
  const crestSize = 49;
  const gap = 10;
  const centerX = 540;
  const crestY = 311;
  const baseline = 353;
  const font = '500 50px Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.save();
  ctx.font = font;
  const textWidth = ctx.measureText(team).width;
  const totalWidth = crestSize + gap + textWidth;
  const left = centerX - totalWidth / 2;
  ctx.restore();
  ctx.drawImage(crest, left, crestY, crestSize, crestSize);
  drawText(ctx, team, left + crestSize + gap, baseline, font, "#fff", "left", true);
}

async function exportPoster() {
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 432;
  const ctx = canvas.getContext("2d");
  try {
    if (state.crestPromise) await state.crestPromise;
    const background = await loadImage("assets/template-clean.jpg");
    ctx.drawImage(background, 0, 0, 1080, 432);
    const values = getValues();
    const trophy = await loadImage("assets/original-trophy.png");
    ctx.drawImage(trophy, 175, 98, 65, 74);
    drawText(ctx, `懂球帝中超${values.round}MVP`, 243, 163, '900 56px Arial, "PingFang SC", "Microsoft YaHei", sans-serif', "#fff23c", "left", false);
    let playerSize = 78;
    ctx.font = `900 ${playerSize}px Arial, "PingFang SC", "Microsoft YaHei", sans-serif`;
    while (ctx.measureText(values.player).width > 730 && playerSize > 42) {
      playerSize -= 1;
      ctx.font = `900 ${playerSize}px Arial, "PingFang SC", "Microsoft YaHei", sans-serif`;
    }
    drawText(ctx, values.player, 540, 275, `900 ${playerSize}px Arial, "PingFang SC", "Microsoft YaHei", sans-serif`, "#fff", "center", true);
    const crest = await loadImage(state.crestUrl);
    drawCenteredTeam(ctx, values.team, crest);
    const blob = await canvasToBlob(canvas, "image/jpeg", .94);
    triggerDownload(blob, `${values.player}-中超MVP海报.jpg`);
    showToast("海报已导出");
  } catch (error) {
    showToast("导出失败，请检查图片素材");
  }
}

async function exportThumbnail() {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 270;
  const ctx = canvas.getContext("2d");
  try {
    const values = getValues();
    const isOriginal = useOriginalThumbnail(values);
    const background = await loadImage(isOriginal ? THUMBNAIL_ORIGINAL_SOURCE : THUMBNAIL_CLEAN_SOURCE);
    ctx.drawImage(background, 0, 0, 360, 270);
    if (!isOriginal) {
      drawText(ctx, `懂球帝中超${values.round}`, 39, 130, '600 34px "PingFang SC", "Microsoft YaHei", sans-serif', "#fff", "left", false);
      const playerSize = thumbnailFontSize(values.player);
      drawText(ctx, values.player, 180, 239, `900 ${playerSize}px Arial, "PingFang SC", "Microsoft YaHei", sans-serif`, "#fff23c", "center", false);
    }
    const blob = await canvasToBlob(canvas, "image/jpeg", .95);
    triggerDownload(blob, `${values.player}-中超MVP缩略图.jpg`);
    showToast("缩略图已导出");
  } catch (error) {
    showToast("缩略图导出失败，请重试");
  }
}

function drawCoverCircle(ctx, image, x, y, size) {
  const scale = Math.max(size / image.width, size / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const drawX = x + (size - width) / 2;
  const drawY = y;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.clip();
  ctx.drawImage(image, drawX, drawY, width, height);
  ctx.restore();
}

function drawCoverRoundedImage(ctx, image, x, y, width, height, radius) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const drawX = x + (width - drawWidth) / 2;
  // Match the preview's object-position: center top while preserving aspect ratio.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.clip();
  ctx.drawImage(image, drawX, y, drawWidth, drawHeight);
  ctx.restore();
}

function drawSegmentedText(ctx, segments, centerX, baseline, font, gapBefore = {}) {
  ctx.save();
  ctx.font = font;
  const widths = segments.map((segment) => ctx.measureText(segment.text).width);
  const totalWidth = widths.reduce((sum, width) => sum + width, 0) + segments.reduce((sum, segment) => sum + (gapBefore[segment.key] || 0), 0);
  let x = centerX - totalWidth / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  segments.forEach((segment, index) => {
    x += gapBefore[segment.key] || 0;
    ctx.fillStyle = segment.color;
    ctx.fillText(segment.text, x, baseline);
    x += widths[index];
  });
  ctx.restore();
}

function drawVoteTitle(ctx, round, layout) {
  const digits = round.match(/\d+/)?.[0] || round;
  if (digits === "21") return;
  const font = `700 ${layout.fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  const white = "#fff";
  const yellow = "#fff23c";
  if (layout.variant === "thumbnail") {
    drawSegmentedText(ctx, [
      { key: "prefix", text: "懂球帝中超第", color: white },
      { key: "digits", text: digits, color: white },
      { key: "suffix", text: "轮", color: white }
    ], layout.centerX, layout.firstBaseline, font, {});
    drawSegmentedText(ctx, [
      { key: "mvp", text: "MVP", color: yellow },
      { key: "label", text: "评选", color: white }
    ], layout.centerX, layout.secondBaseline, `700 ${layout.subFontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`, { mvp: 0, label: layout.subGap });
    return;
  }
  drawSegmentedText(ctx, [
    { key: "prefix", text: "懂球帝中超第", color: white },
    { key: "digits", text: digits, color: white },
    { key: "suffix", text: "轮", color: white },
    { key: "mvp", text: "MVP", color: yellow },
    { key: "label", text: "评选", color: white }
  ], layout.centerX, layout.baseline, font, { mvp: layout.mvpGap });
}

async function exportVoteSlide() {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 432;
  const ctx = canvas.getContext("2d");
  try {
    const changedRound = (voteRoundInput.value.trim().match(/\d+/)?.[0] || voteRoundInput.value.trim()) !== "21";
    const background = await loadImage(changedRound ? "assets/vote-slide-title-blank-v8.jpg?v=20260902-1605" : "assets/vote-slide-blank-no-crest-base.jpg");
    ctx.drawImage(background, 0, 0, 1080, 432);
    drawVoteTitle(ctx, voteRoundInput.value.trim(), { variant: "slide", centerX: 584, baseline: 166, fontSize: 56, mvpGap: 10 });
    const leftPositions = [135, 303, 470, 632, 794];
    for (let index = 0; index < state.voteSelections.length; index += 1) {
      const player = state.voteSelections[index];
      if (!player) continue;
      const crestUrl = await getCircularCrest(player.team_logo);
      const [avatar, crest] = await Promise.all([
        player.person_logo ? loadImage(player.person_logo).catch(() => null) : Promise.resolve(null),
        loadImage(crestUrl)
      ]);
      if (avatar) {
        drawCoverCircle(ctx, avatar, leftPositions[index], 206, 150);
      }
      ctx.drawImage(crest, leftPositions[index] + 111, 306, 49, 49);
    }
    const blob = await canvasToBlob(canvas, "image/jpeg", .95);
    triggerDownload(blob, `${voteRoundInput.value.trim() || "中超"}-MVP投票幻灯.jpg`);
    showToast("投票幻灯已导出");
  } catch (error) {
    showToast("投票幻灯导出失败，请检查球员图片");
  }
}

async function exportVoteThumbnail() {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 270;
  const ctx = canvas.getContext("2d");
  try {
    const changedRound = (voteRoundInput.value.trim().match(/\d+/)?.[0] || voteRoundInput.value.trim()) !== "21";
    const background = await loadImage(changedRound ? "assets/vote-thumbnail-title-blank-v6.jpg?v=20260902-1605" : "assets/vote-thumbnail-template.jpg");
    ctx.drawImage(background, 0, 0, 360, 270);
    drawVoteTitle(ctx, voteRoundInput.value.trim(), { variant: "thumbnail", centerX: 180, firstBaseline: 164, secondBaseline: 231, fontSize: 34, subFontSize: 43, subGap: 6 });
    const blob = await canvasToBlob(canvas, "image/jpeg", .95);
    triggerDownload(blob, `${voteRoundInput.value.trim() || "中超"}-MVP投票缩略图.jpg`);
    showToast("投票缩略图已导出");
  } catch (error) {
    showToast("投票缩略图导出失败，请重试");
  }
}

function drawRoundedPanel(ctx, x, y, width, height, radius, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 5) {
  const value = String(text || "").trim();
  if (!value) return;
  const lines = [];
  let line = "";
  for (const character of value) {
    const candidate = line + character;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line); line = character;
    } else line = candidate;
  }
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((item, index) => ctx.fillText(item, x, y + index * lineHeight));
}

function wrapCanvasText(ctx, text, maxWidth) {
  const value = String(text || "").trim();
  if (!value) return [];
  const lines = [];
  for (const paragraph of value.split(/\r?\n/)) {
    let line = "";
    for (const character of paragraph) {
      const candidate = line + character;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = character;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawFittedExpertComment(ctx, text, x, top, maxWidth, maxHeight) {
  if (!String(text || "").trim()) return;
  const family = 'Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
  let size = EXPERT_COMMENT_BASE_SIZE;
  let lines = [];
  let lineHeight = size * EXPERT_COMMENT_LINE_HEIGHT;
  for (; size >= EXPERT_COMMENT_MIN_SIZE; size -= 0.5) {
    ctx.font = `400 ${size}px ${family}`;
    lines = wrapCanvasText(ctx, text, maxWidth);
    lineHeight = size * EXPERT_COMMENT_LINE_HEIGHT;
    const textHeight = size * 0.95 + Math.max(0, lines.length - 1) * lineHeight;
    if (textHeight <= maxHeight) break;
  }
  ctx.font = `400 ${Math.max(EXPERT_COMMENT_MIN_SIZE, size)}px ${family}`;
  ctx.fillStyle = "#fff";
  lineHeight = Math.max(EXPERT_COMMENT_MIN_SIZE, size) * EXPERT_COMMENT_LINE_HEIGHT;
  const maxLines = Math.max(1, Math.floor((maxHeight - Math.max(EXPERT_COMMENT_MIN_SIZE, size) * 0.95) / lineHeight) + 1);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[lines.length - 1] || "";
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last}…`;
  }
  const baselineOffset = Math.max(EXPERT_COMMENT_MIN_SIZE, size) * 0.82;
  lines.forEach((line, index) => ctx.fillText(line, x, top + baselineOffset + index * lineHeight));
}

function drawFittedRatioPlayerName(ctx, text, x, baseline, maxWidth) {
  const value = String(text || "");
  if (!value) return;
  const family = 'Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
  let size = RATIO_PLAYER_NAME_BASE_SIZE;
  for (; size >= RATIO_PLAYER_NAME_MIN_SIZE; size -= 0.5) {
    ctx.font = `700 ${size}px ${family}`;
    if (ctx.measureText(value).width <= maxWidth) break;
  }
  drawText(ctx, value, x, baseline, `700 ${Math.max(RATIO_PLAYER_NAME_MIN_SIZE, size)}px ${family}`, "#fff", "left", false);
}

async function exportRatio() {
  const canvas = document.createElement("canvas");
  canvas.width = 1000; canvas.height = 1000;
  const ctx = canvas.getContext("2d");
  try {
    const background = await loadImage(RATIO_CLEAN_SOURCE);
    ctx.drawImage(background, 0, 0, 1000, 1000);
    const ratioTitle = ratioTitleText(state.ratioRound);
    const ratioTitleSize = ratioRoundFontSize(ratioTitle);
    drawText(ctx, ratioTitle, 64, 121, `800 ${ratioTitleSize}px "PingFang SC", "Hiragino Sans GB", "STHeiti", "Microsoft YaHei", sans-serif`, "#fff23c", "left", false);
    drawText(ctx, "投票比例", 720, 126, '800 56px "PingFang SC", "Hiragino Sans GB", "STHeiti", "Microsoft YaHei", sans-serif', "#fff", "left", false);
    const rowTops = [170, 316, 463, 609, 757];
    const rowColors = ["#5c18be", "#07529b", "#07529b", "#07529b", "#07529b"];
    const centers = [475, 615, 752, 870];
    for (let index = 0; index < 5; index += 1) {
      const y = rowTops[index];
      ctx.fillStyle = rowColors[index]; ctx.fillRect(61, y, 878, 127);
      ctx.fillStyle = "#fff"; ctx.fillRect(62, y + 1, 125, 125);
      const player = state.ratioSelections[index];
      if (player) {
        const avatar = player.person_logo ? await loadImage(player.person_logo).catch(() => null) : null;
        if (avatar) {
          ctx.drawImage(avatar, 62, y + 1, 125, 125);
        }
        drawFittedRatioPlayerName(ctx, player.person_name, 207, y + 61, RATIO_PLAYER_NAME_MAX_WIDTH);
        drawText(ctx, player.team_name || "", 207, y + 97, '700 24px Arial, "PingFang SC", "Microsoft YaHei", sans-serif', "#fff", "left", false);
      }
      const labels = ["球迷", "评审团", "编辑部", "总比例"];
      labels.forEach((label, column) => drawText(ctx, label, centers[column], y + 48, '700 21px Arial, "PingFang SC", "Microsoft YaHei", sans-serif', "#fff", "center", false));
      const values = state.ratioPercentages.slice(index * 4, index * 4 + 4);
      values.forEach((value, column) => drawText(ctx, formatRatioValue(value), centers[column], y + 92, '700 27px Arial, "PingFang SC", "Microsoft YaHei", sans-serif', "#fff", "center", false));
    }
    const blob = await canvasToBlob(canvas, "image/jpeg", .95);
    triggerDownload(blob, `${state.ratioRound || "中超"}-MVP投票比例.jpg`);
    showToast("投票比例已导出");
  } catch (error) {
    showToast("投票比例导出失败，请检查图片素材");
  }
}

async function exportExpert() {
  const canvas = document.createElement("canvas");
  canvas.width = 1000; canvas.height = 1837;
  const ctx = canvas.getContext("2d");
  try {
    const background = await loadImage(EXPERT_BACKGROUND_SOURCE);
    ctx.drawImage(background, 0, 0, 1000, 1837);
    const tops = [171, 495, 819, 1143, 1467];
    const cardHeight = 300;
    const cleanBackdrop = ctx.createLinearGradient(0, 171, 0, 1767);
    cleanBackdrop.addColorStop(0, "rgb(1,83,159)");
    cleanBackdrop.addColorStop(0.2, "rgb(2,87,168)");
    cleanBackdrop.addColorStop(0.41, "rgb(0,107,189)");
    cleanBackdrop.addColorStop(0.61, "rgb(3,124,205)");
    cleanBackdrop.addColorStop(1, "rgb(3,124,205)");
    ctx.fillStyle = cleanBackdrop;
    ctx.fillRect(30, 171, 940, 1596);
    const rows = state.expertRows;
    for (let index = 0; index < 5; index += 1) {
      const row = rows[index];
      const y = tops[index];
      const color = index === 4 ? "#5c18be" : "#07529b";
      drawRoundedPanel(ctx, 30, y, 940, cardHeight, 32, color);
      const avatarUrl = row.avatar || (index === 4 ? "assets/expert-editorial.jpg" : "");
      if (avatarUrl) {
        const avatar = await loadImage(avatarUrl);
        drawCoverRoundedImage(ctx, avatar, 70, y + 40, 110, 110, 17);
      }
      const metaX = 202;
      const name = row.name || "";
      const title = row.title || "";
      ctx.font = '700 28px Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
      const nameWidth = ctx.measureText(name).width;
      ctx.font = '400 27px Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
      const titleWidth = ctx.measureText(title).width;
      if (name || title) drawRoundedPanel(ctx, metaX, y + 39, Math.min(650, nameWidth + titleWidth + 43), 52, 12, index === 4 ? "#43128e" : "#06417f");
      drawText(ctx, name, metaX + 19, y + 75, '700 28px Arial, "PingFang SC", "Microsoft YaHei", sans-serif', "#fff", "left", false);
      drawText(ctx, title, metaX + 19 + nameWidth + 18, y + 75, '400 27px Arial, "PingFang SC", "Microsoft YaHei", sans-serif', "#13a6e8", "left", false);
      drawText(ctx, `投给 ${row.target || ""}`, metaX, y + 130, '900 40px Arial, "PingFang SC", "Microsoft YaHei", sans-serif', "#fff23c", "left", false);
      drawFittedExpertComment(ctx, row.comment, 70, y + EXPERT_COMMENT_TOP, 860, EXPERT_COMMENT_HEIGHT);
    }
    const blob = await canvasToBlob(canvas, "image/jpeg", .95);
    triggerDownload(blob, "中超MVP专家意见.jpg");
    showToast("专家意见已导出");
  } catch (error) {
    showToast("专家意见导出失败，请检查图片素材");
  }
}

function exportCurrentView() {
  if (navigationState.mode === "vote") {
    return navigationState.view === "thumbnail" ? exportVoteThumbnail() : exportVoteSlide();
  }
  if (navigationState.view === "ratio") return exportRatio();
  if (navigationState.view === "expert") return exportExpert();
  return navigationState.view === "thumbnail" ? exportThumbnail() : exportPoster();
}

function initializeHistory() {
  state.history = [{ ...getValues(), crestUrl: DEFAULTS.crest, crestTeamId: "" }];
  state.historyIndex = 0;
}

[roundInput, playerInput].forEach((input) => {
  input.addEventListener("input", () => {
    updatePreview();
    if (input === playerInput) updatePlayerStatus();
  });
});

voteRoundInput.addEventListener("input", updateVoteRound);
votePlayerInputs.forEach((input, index) => {
  input.addEventListener("focus", () => renderVotePlayerMenu(index));
  input.addEventListener("input", () => {
    updateVoteCandidate(index);
    renderVotePlayerMenu(index);
  });
  input.addEventListener("change", () => updateVoteCandidate(index));
});

ratioRoundInput.addEventListener("input", updateRatioRound);
ratioPlayerInputs.forEach((input, index) => {
  input.addEventListener("focus", () => renderRatioPlayerMenu(index));
  input.addEventListener("input", () => { updateRatioPlayer(index); renderRatioPlayerMenu(index); });
  input.addEventListener("change", () => updateRatioPlayer(index));
});
ratioPercentageInputs.forEach((input) => input.addEventListener("input", updateRatioValues));

expertFieldIds.forEach((id) => {
  const input = document.getElementById(id);
  if (!input) return;
  input.addEventListener("input", () => {
    const match = id.match(/(Name|Title|Target|Avatar|Comment)(\d+)$/);
    if (!match) return;
    const kind = match[1].toLowerCase();
    const index = Number(match[2]) - 1;
    if (kind === "avatar") return;
    state.expertRows[index][kind] = input.value;
    updateExpertPreview();
  });
  if (input.type === "file") input.addEventListener("change", () => readImage(input.files?.[0], (source) => { const index = Number(id.match(/\d+$/)[0]) - 1; state.expertRows[index].avatar = source; updateExpertPreview(); }));
});

teamInput.addEventListener("focus", () => renderTeamSuggestions(teamInput.value));
teamInput.addEventListener("input", () => {
  const exactTeam = state.teams.find((team) => team.team_name === teamInput.value.trim());
  if (exactTeam) {
    selectTeam(exactTeam);
    return;
  }
  state.selectionVersion += 1;
  state.selectedTeam = null;
  state.crestPromise = null;
  state.crestUrl = "";
  state.crestTeamId = "";
  $("#crestFileName").textContent = teamInput.value.trim() ? `${teamInput.value.trim()}队徽` : "未选择队徽";
  crestSourceNote.textContent = "输入完整俱乐部名称后自动加载";
  $("#crestUploadPreview").removeAttribute("src");
  posterCrest.removeAttribute("src");
  posterCrest.hidden = true;
  teamStatus.textContent = state.teams.length ? "请选择一个中超球队以自动匹配队徽" : "正在加载中超球队…";
  updatePreview();
  renderTeamSuggestions(teamInput.value);
});
teamInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeTeamSuggestions();
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".team-input-wrap")) closeTeamSuggestions();
  if (!event.target.closest(".vote-player-field") && !event.target.closest("#votePlayerMenu")) closeVotePlayerMenu();
  if (!event.target.closest(".ratio-player-fields") && !event.target.closest("#ratioPlayerMenu")) { ratioPlayerMenu.hidden = true; ratioPlayerMenu.replaceChildren(); }
});
window.addEventListener("resize", () => { closeVotePlayerMenu(); ratioPlayerMenu.hidden = true; ratioPlayerMenu.replaceChildren(); resizeSpecialStage(ratioStage, 1000, 1000, "ratioPreviewScale"); resizeSpecialStage(expertStage, 1000, 1837, "expertPreviewScale"); });
window.addEventListener("scroll", () => { closeVotePlayerMenu(); ratioPlayerMenu.hidden = true; ratioPlayerMenu.replaceChildren(); }, true);

modeButtons.forEach((button) => {
  button.addEventListener("click", () => updateNavigation({ mode: button.dataset.mode, view: "slide" }));
});

subnavButtons.forEach((button) => {
  button.addEventListener("click", () => updateNavigation({ mode: button.dataset.mode, view: button.dataset.view }));
});

$("#resetButton").addEventListener("click", () => {
  if (navigationState.mode === "vote") {
    voteRoundInput.value = VOTE_DEFAULTS.round;
    votePlayerInputs.forEach((input, index) => {
      input.value = VOTE_DEFAULTS.players[index];
      updateVoteCandidate(index);
    });
    updateVoteRound();
    showToast("已恢复投票模板默认内容");
    return;
  }
  if (navigationState.view === "ratio") {
    ratioRoundInput.value = RATIO_DEFAULTS.round;
    ratioPlayerInputs.forEach((input, index) => { input.value = RATIO_DEFAULTS.players[index]; updateRatioPlayer(index); });
    ratioPercentageInputs.forEach((input) => { input.value = ""; });
    updateRatioRound(); updateRatioValues();
    showToast("已恢复投票比例模板默认内容");
    return;
  }
  if (navigationState.view === "expert") {
    state.expertRows = EXPERT_DEFAULTS.rows.map((row) => ({ ...row }));
    syncExpertControlsFromState();
    updateExpertPreview();
    showToast("已恢复专家意见模板默认内容");
    return;
  }
  roundInput.value = DEFAULTS.round;
  playerInput.value = DEFAULTS.player;
  teamInput.value = DEFAULTS.team;
  state.selectedTeam = state.teams.find((team) => team.team_name === DEFAULTS.team) || null;
  state.crestUrl = DEFAULTS.crest;
  state.crestTeamId = "";
  $("#crestFileName").textContent = "浙江队徽";
  $("#crestUploadPreview").src = DEFAULTS.crest;
  updatePreview();
  if (state.selectedTeam) selectTeam(state.selectedTeam);
  showToast("已恢复模板默认内容");
});

$("#undoButton").addEventListener("click", () => {
  if (state.historyIndex <= 0) return showToast("没有可撤销的修改");
  state.historyIndex -= 1;
  applySnapshot(state.history[state.historyIndex]);
  showToast("已撤销");
});

$("#redoButton").addEventListener("click", () => {
  if (state.historyIndex >= state.history.length - 1) return showToast("没有可重做的修改");
  state.historyIndex += 1;
  applySnapshot(state.history[state.historyIndex]);
  showToast("已重做");
});

$("#downloadButton").addEventListener("click", exportCurrentView);
$("#fitButton").addEventListener("click", () => {
  if (navigationState.view === "ratio") resizeSpecialStage(ratioStage, 1000, 1000, "ratioPreviewScale");
  else if (navigationState.view === "expert") resizeSpecialStage(expertStage, 1000, 1837, "expertPreviewScale");
  else resizeArtboard();
  showToast("预览已适配当前窗口");
});
if ("ResizeObserver" in window) new ResizeObserver(resizeArtboard).observe(stage);
if ("ResizeObserver" in window && thumbnailStage) new ResizeObserver(resizeThumbnail).observe(thumbnailStage);
window.addEventListener("resize", resizeArtboard);
initializeHistory();
syncExpertControlsFromState();
updateNavigation();
updatePreview({ record: false });
updateVoteRound();
updateRatioRound();
updateRatioValues();
updateExpertPreview();
votePlayerInputs.forEach((_, index) => updateVoteCandidate(index));
ratioPlayerInputs.forEach((_, index) => updateRatioPlayer(index));
resizeArtboard();
resizeThumbnail();
loadCslData();
