const ALL_LABEL = "All Students";

const KEY_CASE_TYPES = [
  "Total Anes Cases",
  "Total Clinical Hours",
  "2-12yrs",
  "< 2yrs",
  "OB Mgmt",
  "Cesarean Deliv",
  "Analgesia Labor",
  "Intracranial",
  "Intrathoracic",
  "Heart Open",
  "Intrathoracic Lung",
  "Reg Admin",
  "Placement Non-PICC",
];

let allData = { teams: {} };
let activeTeam = ALL_LABEL;

async function loadData() {
  const res = await fetch("cases.json", { cache: "no-store" });
  allData = await res.json();
  renderGeneratedAt();
  renderTeamTabs();
  renderGapsTables();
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
  const teams = [ALL_LABEL, ...Object.keys(allData.teams)];
  teams.forEach((team) => {
    const btn = document.createElement("button");
    btn.className = "tab-btn" + (team === activeTeam ? " active" : "");
    btn.textContent = team;
    btn.onclick = () => {
      activeTeam = team;
      renderTeamTabs();
      renderGapsTables();
    };
    nav.appendChild(btn);
  });
}

function renderGapsTables() {
  const container = document.getElementById("gaps-container");
  container.innerHTML = "";

  const teams = activeTeam === ALL_LABEL ? Object.keys(allData.teams) : [activeTeam];

  teams.forEach((team) => {
    const teamData = allData.teams[team];
    if (!teamData) return;

    const heading = document.createElement("h2");
    heading.className = "team-group-heading";
    heading.textContent = team;
    container.appendChild(heading);

    let anyTable = false;

    KEY_CASE_TYPES.forEach((caseType) => {
      const threshold = teamData.thresholds[caseType];
      if (!threshold) return;

      const rows = teamData.students
        .map((s) => ({ name: s.name, actual: s.cases[caseType] ?? 0 }))
        .filter((r) => r.actual < threshold.required)
        .sort((a, b) => (threshold.required - b.actual) - (threshold.required - a.actual));

      if (rows.length === 0) return;
      anyTable = true;

      const section = document.createElement("section");
      section.className = "edits-table-section";
      section.innerHTML = `
        <h3>${caseType}</h3>
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Minimum Required</th>
              <th>Reported</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
              <tr>
                <td>${r.name}</td>
                <td>${threshold.required}</td>
                <td>${r.actual}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      `;
      container.appendChild(section);
    });

    if (!anyTable) {
      const p = document.createElement("p");
      p.className = "meta";
      p.textContent = "All students have met the minimum requirements for every key category.";
      container.appendChild(p);
    }
  });
}

loadData();
