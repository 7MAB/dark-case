
const defaultRoles = [
  { id: "criminal", name: "المجرم", description: "يحاول يخفي جريمته", count: 1, enabled: true },
  { id: "detective", name: "المحقق", description: "يحاول يكشف المجرم", count: 1, enabled: true },
  { id: "lawyer", name: "المحامي", description: "يساعد في الدفاع", count: 1, enabled: true }
];

let players = [];
let roles = JSON.parse(JSON.stringify(defaultRoles));
let assignments = [];
let currentReveal = 0;

const $ = id => document.getElementById(id);

function saveSettings() {
  localStorage.setItem("darkCaseRoles", JSON.stringify(roles));
}

function loadSettings() {
  const saved = localStorage.getItem("darkCaseRoles");
  if (!saved) return;

  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) roles = parsed;
  } catch {
    roles = JSON.parse(JSON.stringify(defaultRoles));
  }
}

function renderPlayers() {
  const list = $("playersList");
  $("playerCount").textContent = `${players.length} لاعبين`;

  if (!players.length) {
    list.innerHTML = '<p class="empty">ما أضفت أي لاعب للحين</p>';
    return;
  }

  list.innerHTML = players.map((player, index) => `
    <div class="player-item">
      <span>${escapeHTML(player)}</span>
      <button class="remove-player" data-index="${index}" aria-label="حذف اللاعب">×</button>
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
        <input type="checkbox" data-action="toggle" data-index="${index}" ${role.enabled ? "checked" : ""} aria-label="تفعيل الدور">
      </div>
    </div>
  `).join("");

  list.querySelectorAll("button").forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.index);
      const role = roles[index];

      if (button.dataset.action === "plus") {
        role.count++;
      } else if (button.dataset.action === "minus") {
        role.count = Math.max(0, role.count - 1);
      }

      renderRoles();
      saveSettings();
    });
  });

  list.querySelectorAll('input[type="checkbox"]').forEach(input => {
    input.addEventListener("change", () => {
      roles[Number(input.dataset.index)].enabled = input.checked;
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

function distributeRoles() {
  if (players.length < 3) {
    alert("نحتاج 3 لاعبين على الأقل عشان تبدأ القضية");
    return;
  }

  const selectedRoles = roles
    .filter(role => role.enabled && role.count > 0)
    .flatMap(role => Array(role.count).fill(role.name));

  if (selectedRoles.length !== players.length) {
    alert(`عدد الأدوار (${selectedRoles.length}) لازم يساوي عدد اللاعبين (${players.length})`);
    return;
  }

  assignments = shuffle(selectedRoles).map((role, index) => ({
    player: players[index],
    role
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
        <button class="primary-btn full-btn" id="backBtn">العودة للإعدادات</button>
      </div>
    `;

    $("backBtn").addEventListener("click", resetGame);
    return;
  }

  content.innerHTML = `
    <div class="reveal-card">
      <p>سلّم الجهاز للاعب</p>
      <h3>${escapeHTML(assignment.player)}</h3>
      <p>اضغط الزر عشان تكشف دورك</p>
      <button class="primary-btn full-btn" id="showRoleBtn">كشف دوري</button>
      <div id="roleResult" class="hidden">
        <h3>${escapeHTML(assignment.role)}</h3>
        <p>احفظ دورك ولا تخلي أحد يشوف الشاشة</p>
        <button class="primary-btn full-btn" id="nextPlayerBtn">التالي</button>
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

function resetGame() {
  assignments = [];
  currentReveal = 0;
  $("reveal").classList.add("hidden");
  $("setup").classList.remove("hidden");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

$("addPlayerBtn").addEventListener("click", addPlayer);

$("playerName").addEventListener("keydown", event => {
  if (event.key === "Enter") addPlayer();
});

$("distributeBtn").addEventListener("click", distributeRoles);

$("startBtn").addEventListener("click", () => {
  $("setup").scrollIntoView({ behavior: "smooth" });
});

loadSettings();
renderPlayers();
renderRoles();

