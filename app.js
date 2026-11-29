
const defaultRoles = [
  { id: "criminal", name: "المجرم", description: "يختار لاعب يقتله كل ليلة", count: 1, enabled: true },
  { id: "doctor", name: "الطبيب", description: "يحمي لاعب من القتل كل ليلة", count: 1, enabled: true },
  { id: "detective", name: "المحقق", description: "يحصل على تلميح كل ليلة", count: 1, enabled: true },
  { id: "lawyer", name: "المحامي", description: "يحصل على تلميح كل ليلة", count: 1, enabled: true },
  { id: "peaceful", name: "المسالم", description: "يناقش ويصوّت مع اللاعبين", count: 2, enabled: true }
];

let players = [];
let roles = JSON.parse(JSON.stringify(defaultRoles));
let assignments = [];
let currentReveal = 0;

let alivePlayers = [];
let deadPlayers = [];
let phase = "night";
let nightNumber = 1;
let nightQueue = [];
let queueIndex = 0;
let nightVictim = null;
let protectedPlayer = null;
let votes = {};
let voteQueue = [];
let voteIndex = 0;
let secondsLeft = 0;
let timerInterval = null;
let gameFinished = false;

const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function saveSettings() {
  localStorage.setItem("darkCaseRoles", JSON.stringify(roles));
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("darkCaseRoles"));
    if (Array.isArray(saved)) {
      roles = defaultRoles.map(defaultRole => {
        const oldRole = saved.find(role => role.id === defaultRole.id);
        return oldRole ? { ...defaultRole, ...oldRole } : defaultRole;
      });
    }
  } catch {
    roles = JSON.parse(JSON.stringify(defaultRoles));
  }
}

function renderPlayers() {
  const list = $("playersList");
  if (!list) return;

  $("playerCount").textContent = `${players.length} لاعبين`;

  if (!players.length) {
    list.innerHTML = '<p class="empty">ما أضفت أي لاعب للحين</p>';
    return;
  }

  list.innerHTML = players.map((player, index) => `
    <div class="player-item">
      <span>${escapeHTML(player)}</span>
      <button class="remove-player" data-index="${index}">×</button>
    </div>
  `).join("");

  list.querySelectorAll(".remove-player").forEach(button => {
    button.addEventListener("click", () => {
      players.splice(Number(button.dataset.index), 1);
      renderPlayers();
    });
  });
}

function renderRoles() {
  const list = $("rolesList");
  if (!list) return;

  list.innerHTML = roles.map((role, index) => `
    <div class="role-item ${role.enabled ? "" : "role-disabled"}">
      <div class="role-info">
        <strong>${escapeHTML(role.name)}</strong>
        <small>${escapeHTML(role.description)}</small>
      </div>
      <div class="role-controls">
        <button data-action="minus" data-index="${index}">−</button>
        <span class="role-count">${role.count}</span>
        <button data-action="plus" data-index="${index}">+</button>
        <input type="checkbox" data-action="toggle" data-index="${index}"
          ${role.enabled ? "checked" : ""} aria-label="تفعيل الدور">
      </div>
    </div>
  `).join("");

  list.querySelectorAll("button").forEach(button => {
    button.addEventListener("click", () => {
      const role = roles[Number(button.dataset.index)];

      if (button.dataset.action === "plus") {
        role.count++;
        role.enabled = true;
      } else {
        role.count = Math.max(0, role.count - 1);
      }

      renderRoles();
      saveSettings();
    });
  });

  list.querySelectorAll('input[type="checkbox"]').forEach(input => {
    input.addEventListener("change", () => {
      const role = roles[Number(input.dataset.index)];
      role.enabled = input.checked;

      if (!role.enabled) role.count = 0;
      if (role.enabled && role.count === 0) role.count = 1;

      renderRoles();
      saveSettings();
    });
  });
}

function addPlayer() {
  const input = $("playerName");
  const name = input.value.trim();

  if (!name) {
    alert("اكتب اسم اللاعب أول");
    return;
  }

  if (players.some(player => player.toLowerCase() === name.toLowerCase())) {
    alert("الاسم موجود من قبل");
    return;
  }

  players.push(name);
  input.value = "";
  renderPlayers();
  input.focus();
}

function shuffle(array) {
  const result = [...array];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function getRole(player) {
  return assignments.find(item => item.player === player)?.roleId;
}

function getRoleName(roleId) {
  return roles.find(role => role.id === roleId)?.name || roleId;
}

function distributeRoles() {
  if (players.length < 4) {
    alert("نحتاج 4 لاعبين على الأقل عشان تبدأ القضية");
    return;
  }

  const selectedRoles = roles
    .filter(role => role.enabled && role.id !== "peaceful" && role.count > 0)
    .flatMap(role => Array(role.count).fill(role.id));

  const peacefulRole = roles.find(role => role.id === "peaceful");

  if (!peacefulRole || !peacefulRole.enabled) {
    alert("لازم يكون دور المسالمين مفعّل");
    return;
  }

  const peacefulCount = players.length - selectedRoles.length;

  if (peacefulCount < 1) {
    alert("خل فيه لاعب واحد على الأقل يكون مسالم");
    return;
  }

  const finalRoles = [
    ...selectedRoles,
    ...Array(peacefulCount).fill("peaceful")
  ];

  if (!finalRoles.includes("criminal")) {
    alert("لازم تضيف مجرم واحد على الأقل");
    return;
  }

  assignments = shuffle(finalRoles).map((roleId, index) => ({
    player: players[index],
    roleId,
    role: getRoleName(roleId)
  }));

  currentReveal = 0;
  $("setup").classList.add("hidden");
  $("reveal").classList.remove("hidden");

  renderReveal();
}

function renderReveal() {
  const content = $("revealContent");
  const assignment = assignments[currentReveal];

  if (!assignment) {
    content.innerHTML = `
      <div class="reveal-card">
        <h3>خلص توزيع الأدوار</h3>
        <p>كل اللاعبين عرفوا أدوارهم، استعدوا للقضية</p>
        <button class="primary-btn full-btn" id="beginGameBtn">ابدأ القضية</button>
      </div>
    `;

    $("beginGameBtn").addEventListener("click", startGame);
    return;
  }

  content.innerHTML = `
    <div class="reveal-card">
      <p>سلّم الجهاز للاعب</p>
      <h3>${escapeHTML(assignment.player)}</h3>
      <p>تأكد إن محد يشوف الشاشة غيرك</p>
      <button class="primary-btn full-btn" id="showRoleBtn">كشف دوري</button>
      <div id="roleResult" class="hidden">
        <h3>${escapeHTML(assignment.role)}</h3>
        <p>احفظ دورك ولا تعلم أحد</p>
        <button class="primary-btn full-btn" id="nextPlayerBtn">إخفاء الدور واللي بعدي</button>
      </div>
    </div>
  `;

  $("showRoleBtn").addEventListener("click", () => {
    $("roleResult").classList.remove("hidden");
    $("showRoleBtn").classList.add("hidden");
  });

  $("nextPlayerBtn").addEventListener("click", () => {
    currentReveal++;
    renderReveal();
  });
}

function startGame() {
  alivePlayers = [...players];
  deadPlayers = [];
  nightNumber = 1;
  gameFinished = false;

  $("reveal").classList.add("hidden");
  $("game").classList.remove("hidden");
  $("hostPanel").classList.remove("hidden");

  startNight();
}

function getMinutes(id, fallback) {
  const value = Number($(id)?.value);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function startTimer(minutes) {
  clearInterval(timerInterval);
  secondsLeft = minutes * 60;
  updateTimer();

  timerInterval = setInterval(() => {
    secondsLeft--;
    updateTimer();

    if (secondsLeft <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      $("phaseNextBtn")?.classList.remove("hidden");
    }
  }, 1000);
}

function updateTimer() {
  const timer = $("timer");
  if (!timer) return;

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;

  timer.textContent =
    `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function setPhase(title, description) {
  $("phaseTitle").textContent = title;
  $("phaseDescription").textContent = description;
  $("phaseNextBtn").classList.add("hidden");
}

function startNight() {
  if (checkWinner()) return;

  phase = "night";
  nightVictim = null;
  protectedPlayer = null;
  queueIndex = 0;

  setPhase(`الليلة ${nightNumber}`, "الليل بدأ، كل لاعب ينفذ مهمته بسرية");

  nightQueue = shuffle(alivePlayers.filter(player => {
    const role = getRole(player);
    return ["criminal", "doctor", "detective", "lawyer"].includes(role);
  }));

  renderNightAction();
}

function renderNightAction() {
  const content = $("gameContent");

  if (queueIndex >= nightQueue.length) {
    content.innerHTML = `
      <div class="reveal-card">
        <h3>خلصت مهام الليل</h3>
        <p>كل اللاعبين اللي عندهم مهام خلصوا</p>
        <button class="primary-btn full-btn" id="finishNightBtn">إنهاء الليل</button>
      </div>
    `;

    $("finishNightBtn").addEventListener("click", finishNight);
    return;
  }

  const player = nightQueue[queueIndex];
  const role = getRole(player);

  if (role === "criminal") {
    renderTargetAction(player, "المجرم", "اختر اللاعب اللي تبي تتخلص منه", "قتل");
    return;
  }

  if (role === "doctor") {
    renderTargetAction(player, "الطبيب", "اختر اللاعب اللي تبي تحميه الليلة", "حماية");
    return;
  }

  if (role === "detective" || role === "lawyer") {
    const hints = role === "detective"
      ? [
          "المجرم مو من أول لاعبين انضافوا للقائمة",
          "واحد من اللاعبين الباقين دوره مو مسالم",
          "انتبه من اللاعب اللي يحاول يغيّر اتجاه النقاش",
          "عدد المجرمين في القضية واحد على الأقل"
        ]
      : [
          "مو كل شخص ساكت يعتبر بريء",
          "راقب التصويت، ممكن يكشف لك أشياء",
          "المجرم ممكن يحاول يوجّه الاتهام لشخص ثاني",
          "لا تستعجل بالحكم على أي لاعب"
        ];

    const hint = hints[Math.floor(Math.random() * hints.length)];

    content.innerHTML = `
      <div class="reveal-card">
        <p>سلّم الجهاز للاعب</p>
        <h3>${escapeHTML(player)}</h3>
        <p>${role === "detective" ? "المحقق" : "المحامي"} عندك تلميحك الليلة</p>
        <button class="primary-btn full-btn" id="showHintBtn">عرض التلميح</button>
        <div id="hintResult" class="hidden">
          <h3>تلميح الليلة</h3>
          <p>${escapeHTML(hint)}</p>
          <button class="primary-btn full-btn" id="nextNightPlayerBtn">إخفاء التلميح واللي بعدي</button>
        </div>
      </div>
    `;

    $("showHintBtn").addEventListener("click", () => {
      $("hintResult").classList.remove("hidden");
      $("showHintBtn").classList.add("hidden");
    });

    $("nextNightPlayerBtn").addEventListener("click", nextNightPlayer);
  }
}

function renderTargetAction(player, roleName, description, action) {
  const content = $("gameContent");
  const targets = alivePlayers.filter(target => target !== player);

  content.innerHTML = `
    <div class="reveal-card">
      <p>سلّم الجهاز للاعب</p>
      <h3>${escapeHTML(player)}</h3>
      <p>${roleName} — ${description}</p>
      <div class="target-list">
        ${targets.map(target => `
          <button class="add-btn full-btn" data-target="${escapeHTML(target)}">
            ${escapeHTML(target)}
          </button>
        `).join("")}
      </div>
    </div>
  `;

  content.querySelectorAll("[data-target]").forEach(button => {
    button.addEventListener("click", () => {
      const target = button.dataset.target;

      if (action === "قتل") nightVictim = target;
      if (action === "حماية") protectedPlayer = target;

      nextNightPlayer();
    });
  });
}

function nextNightPlayer() {
  queueIndex++;
  renderNightAction();
}

function finishNight() {
  if (nightVictim && nightVictim === protectedPlayer) {
    nightVictim = null;
  }

  if (nightVictim && alivePlayers.includes(nightVictim)) {
    alivePlayers = alivePlayers.filter(player => player !== nightVictim);
    deadPlayers.push(nightVictim);
  }

  const result = nightVictim
    ? `تم العثور على ${escapeHTML(nightVictim)} مقتول`
    : "ما فيه أحد مات الليلة";

  $("gameContent").innerHTML = `
    <div class="reveal-card">
      <h3>نتيجة الليل</h3>
      <p>${result}</p>
      <p>استعدوا للنقاش وحاولوا تعرفون مين المجرم</p>
      <button class="primary-btn full-btn" id="startDiscussionBtn">ابدأ النقاش</button>
    </div>
  `;

  $("startDiscussionBtn").addEventListener("click", startDiscussion);

  if (checkWinner()) return;
}

function startDiscussion() {
  phase = "discussion";
  setPhase("وقت النقاش", "تكلموا مع بعض وحاولوا تعرفون مين المجرم");
  $("gameContent").innerHTML = `
    <div class="reveal-card">
      <h3>افتحوا النقاش</h3>
      <p>اسألوا بعض، دافعوا عن نفسكم، وحاولوا تجمعون الأدلة</p>
      <p>المضيف يقدر ينهي النقاش متى ما خلصتوا</p>
    </div>
  `;

  startTimer(getMinutes("discussionTime", 3));
}

function startVoting() {
  phase = "voting";
  votes = {};
  voteIndex = 0;
  voteQueue = shuffle([...alivePlayers]);

  setPhase("التصويت", "كل لاعب يصوّت بسرية على الشخص اللي يشك فيه");
  renderVote();
}

function renderVote() {
  const content = $("gameContent");

  if (voteIndex >= voteQueue.length) {
    showVotingResults();
    return;
  }

  const voter = voteQueue[voteIndex];
  const targets = alivePlayers.filter(player => player !== voter);

  content.innerHTML = `
    <div class="reveal-card">
      <p>سلّم الجهاز للاعب</p>
      <h3>${escapeHTML(voter)}</h3>
      <p>اختر الشخص اللي تشك فيه</p>
      <div class="target-list">
        ${targets.map(target => `
          <button class="add-btn full-btn" data-vote="${escapeHTML(target)}">
            ${escapeHTML(target)}
          </button>
        `).join("")}
        <button class="add-btn full-btn" data-vote="skip">تخطي التصويت</button>
      </div>
    </div>
  `;

  content.querySelectorAll("[data-vote]").forEach(button => {
    button.addEventListener("click", () => {
      const target = button.dataset.vote;

      if (target !== "skip") {
        votes[target] = (votes[target] || 0) + 1;
      }

      voteIndex++;
      renderVote();
    });
  });
}

function showVotingResults() {
  const content = $("gameContent");
  const sorted = Object.entries(votes).sort((a, b) => b[1] - a[1]);

  if (!sorted.length) {
    content.innerHTML = `
      <div class="reveal-card">
        <h3>ما أحد حصل على أصوات</h3>
        <p>ما تم استبعاد أي لاعب</p>
        <button class="primary-btn full-btn" id="continueAfterVoteBtn">كمل اللعبة</button>
      </div>
    `;
    $("continueAfterVoteBtn").addEventListener("click", afterVoting);
    return;
  }

  const highest = sorted[0][1];
  const winners = sorted.filter(item => item[1] === highest);

  let eliminated = null;

  if (winners.length === 1) {
    eliminated = winners[0][0];
    alivePlayers = alivePlayers.filter(player => player !== eliminated);
    deadPlayers.push(eliminated);
  }

  content.innerHTML = `
    <div class="reveal-card">
      <h3>نتيجة التصويت</h3>
      ${eliminated
        ? `<p>تم استبعاد ${escapeHTML(eliminated)} بعد التصويت</p>`
        : "<p>تعادل التصويت، وما تم استبعاد أحد</p>"
      }
      <div class="vote-results">
        ${sorted.map(([name, count]) => `
          <p>${escapeHTML(name)} — ${count} أصوات</p>
        `).join("")}
      </div>
      <button class="primary-btn full-btn" id="continueAfterVoteBtn">كمل اللعبة</button>
    </div>
  `;

  $("continueAfterVoteBtn").addEventListener("click", afterVoting);
}

function afterVoting() {
  if (checkWinner()) return;

  nightNumber++;
  startNight();
}

function checkWinner() {
  const criminals = alivePlayers.filter(player => getRole(player) === "criminal").length;
  const civilians = alivePlayers.length - criminals;

  if (criminals === 0) {
    finishGame("فاز المسالمون", "قدروا يكشفون كل المجرمين");
    return true;
  }

  if (criminals >= civilians) {
    finishGame("فاز المجرمون", "صار عدد المجرمين أكبر من أو يساوي باقي اللاعبين");
    return true;
  }

  return false;
}

function finishGame(title, description) {
  gameFinished = true;
  phase = "finished";
  clearInterval(timerInterval);

  $("phaseTitle").textContent = title;
  $("phaseDescription").textContent = description;
  $("timer").textContent = "انتهت القضية";
  $("phaseNextBtn").classList.add("hidden");

  $("gameContent").innerHTML = `
    <div class="reveal-card">
      <h2>${escapeHTML(title)}</h2>
      <p>${escapeHTML(description)}</p>
      <h3>الأدوار الحقيقية</h3>
      ${assignments.map(item => `
        <p>${escapeHTML(item.player)} — ${escapeHTML(item.role)}</p>
      `).join("")}
      <button class="primary-btn full-btn" id="playAgainBtn">العبوا من جديد</button>
    </div>
  `;

  $("playAgainBtn").addEventListener("click", resetGame);
}

function endCurrentPhase() {
  if (gameFinished) return;

  clearInterval(timerInterval);

  if (phase === "night") {
    finishNight();
  } else if (phase === "discussion") {
    startVoting();
  } else if (phase === "voting") {
    alert("خلّوا كل اللاعبين يصوّتون أول");
  }
}

function resetGame() {
  clearInterval(timerInterval);

  assignments = [];
  alivePlayers = [];
  deadPlayers = [];
  currentReveal = 0;
  nightNumber = 1;
  gameFinished = false;
  phase = "night";

  $("game").classList.add("hidden");
  $("hostPanel").classList.add("hidden");
  $("reveal").classList.add("hidden");
  $("setup").classList.remove("hidden");

  renderPlayers();
  renderRoles();
}

$("addPlayerBtn").addEventListener("click", addPlayer);

$("playerName").addEventListener("keydown", event => {
  if (event.key === "Enter") addPlayer();
});

$("distributeBtn").addEventListener("click", distributeRoles);

$("startBtn").addEventListener("click", () => {
  $("setup").scrollIntoView({ behavior: "smooth" });
});

$("endPhaseBtn").addEventListener("click", endCurrentPhase);

$("phaseNextBtn").addEventListener("click", () => {
  if (phase === "discussion") startVoting();
});

$("restartBtn").addEventListener("click", () => {
  if (confirm("متأكد تبي تعيد اللعبة من البداية؟")) resetGame();
});

loadSettings();
renderPlayers();
renderRoles();
