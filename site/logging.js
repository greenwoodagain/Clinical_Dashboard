const ALL_LABEL = "All Students";
const TEAMS = [ALL_LABEL, "Team 27", "Team 28"];

let allData = { teams: {} };
let activeTeam = ALL_LABEL;

async function loadData() {
  const res = await fetch("case_logging.json", { cache: "no-store" });
  allData = await res.json();
  renderGeneratedAt();
  renderTeamTabs();
  renderTable();
}

function renderGeneratedAt() {
  const el = document.getElementById("generated-at");
  if (!allData.generated_at) return;
  const d = new Date(allData.generated_at);
  el.textContent = `Last updated: ${d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  })}`;
}

function renderTeamTabs() {
  const nav = document.getElementById("team-tabs");
  nav.innerHTML = "";
  TEAMS.forEach((team) => {
    const btn = document.createElement("button");
    btn.className = "tab-btn" + (team === activeTeam ? " active" : "");
    btn.textContent = team;
    btn.onclick = () => {
      activeTeam = team;
      renderTeamTabs();
      renderTable();
    };
    nav.appendChild(btn);
  });
}

function studentsForActiveTeam() {
  if (activeTeam === ALL_LABEL) {
    return Object.values(allData.teams).flatMap((t) => t.students);
  }
  return allData.teams[activeTeam]?.students || [];
}

function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function renderTable() {
  const students = [...studentsForActiveTeam()].sort((a, b) =>
    a.name < b.name ? -1 : 1
  );
  const tbody = document.getElementById("logging-table-body");
  tbody.innerHTML = "";

  students.forEach((s) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${s.name}</td>
      <td>${formatDate(s.most_recent_log)}</td>
      <td>${s.rating}</td>
      <td class="status-col ${s.compliant ? "check-ok" : "check-warn"}">&#10003;</td>
    `;
    tbody.appendChild(tr);
  });
}

loadData();
