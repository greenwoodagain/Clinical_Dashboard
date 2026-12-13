let allData = { teams: {} };
let shiftEditsData = { teams: {} };
let activeTeam = "All Teams";
let activeMentor = "All";
let showingShiftEdits = false;

async function loadData() {
  const [hoursRes, editsRes] = await Promise.all([
    fetch("data.json", { cache: "no-store" }),
    fetch("shift_edits.json", { cache: "no-store" }),
  ]);
  allData = await hoursRes.json();
  shiftEditsData = await editsRes.json();
  renderGeneratedAt();
  renderTeamTabs();
  renderMentorTabs();
  renderTable();
  renderCharts();
  renderShiftEditsTables();
  setupMentorToggle();
  setupShiftEditsToggle();
}

function setupMentorToggle() {
  const btn = document.getElementById("mentor-toggle-btn");
  const nav = document.getElementById("mentor-tabs");

  btn.onclick = () => {
    const isHidden = nav.classList.contains("hidden");
    if (isHidden) {
      nav.classList.remove("hidden");
      btn.textContent = "Hide Mentors";
    } else {
      nav.classList.add("hidden");
      btn.textContent = "Display by Mentor";
      activeMentor = "All";
      renderMentorTabs();
      renderTable();
      renderCharts();
    }
  };
}

function setupShiftEditsToggle() {
  const btn = document.getElementById("shift-edits-toggle-btn");
  const hoursView = document.getElementById("hours-view");
  const editsView = document.getElementById("shift-edits-view");
  const mentorBtn = document.getElementById("mentor-toggle-btn");
  const mentorTabs = document.getElementById("mentor-tabs");
  let mentorTabsWereVisible = false;

  btn.onclick = () => {
    showingShiftEdits = !showingShiftEdits;
    if (showingShiftEdits) {
      mentorTabsWereVisible = !mentorTabs.classList.contains("hidden");
      hoursView.classList.add("hidden");
      editsView.classList.remove("hidden");
      mentorBtn.classList.add("hidden");
      mentorTabs.classList.add("hidden");
      btn.textContent = "Display Clinical Hours";
    } else {
      hoursView.classList.remove("hidden");
      editsView.classList.add("hidden");
      mentorBtn.classList.remove("hidden");
      if (mentorTabsWereVisible) {
        mentorTabs.classList.remove("hidden");
      }
      btn.textContent = "Display Shift Edits";
    }
  };
}

function allStudents() {
  return Object.values(allData.teams).flatMap((t) => t.students);
}

function renderGeneratedAt() {
  const el = document.getElementById("generated-at");
  if (!allData.generated_at) return;
  const d = new Date(allData.generated_at);
  el.textContent = `Last updated: ${d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  })} · Minimum ${allData.min_weekly_hours} hrs/week (avg over 4 weeks) · Minimum ${allData.min_shifts_30_days} shifts / 30 days`;
}

function renderTeamTabs() {
  const nav = document.getElementById("team-tabs");
  nav.innerHTML = "";
  const teams = ["All Teams", ...Object.keys(allData.teams)];
  teams.forEach((team) => {
    const btn = document.createElement("button");
    btn.className = "tab-btn" + (team === activeTeam ? " active" : "");
    btn.textContent = team;
    btn.onclick = () => {
      activeTeam = team;
      activeMentor = "All";
      renderTeamTabs();
      renderMentorTabs();
      renderTable();
      renderCharts();
      renderShiftEditsTables();
    };
    nav.appendChild(btn);
  });
}

function mentorsForActiveTeam() {
  if (activeTeam === "All Teams") {
    return [...new Set(allStudents().map((s) => s.mentor))].sort();
  }
  return allData.teams[activeTeam]?.mentors || [];
}

function renderMentorTabs() {
  const nav = document.getElementById("mentor-tabs");
  nav.innerHTML = "";
  const mentors = ["All", ...mentorsForActiveTeam()];
  mentors.forEach((mentor) => {
    const btn = document.createElement("button");
    btn.className = "tab-btn secondary" + (mentor === activeMentor ? " active" : "");
    btn.textContent = mentor;
    btn.onclick = () => {
      activeMentor = mentor;
      renderMentorTabs();
      renderTable();
      renderCharts();
    };
    nav.appendChild(btn);
  });
}

function filteredStudents() {
  let students =
    activeTeam === "All Teams"
      ? allStudents()
      : allData.teams[activeTeam]?.students || [];

  if (activeMentor !== "All") {
    students = students.filter((s) => s.mentor === activeMentor);
  }
  return students;
}

function renderTable() {
  const students = filteredStudents();

  const flaggedCount = students.filter((s) => !s.compliant).length;

  document.getElementById("summary").innerHTML = `
    <div class="stat"><div class="value">${students.length}</div><div class="label">Students shown</div></div>
    <div class="stat"><div class="value">${flaggedCount}</div><div class="label">Flagged</div></div>
  `;

  const tbody = document.getElementById("student-table-body");
  tbody.innerHTML = "";

  students.forEach((s) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${s.name}</td>
      <td>${s.team}</td>
      <td>${s.level || ""}</td>
      <td>${s.mentor}</td>
      <td class="${s.under_shifts ? "flagged-cell" : ""}">${s.total_shifts}</td>
      <td>${s.total_hours}</td>
      <td class="${s.under_hours ? "flagged-cell" : ""}">${s.avg_weekly_hours}</td>
      <td>${s.avg_shift_length}</td>
      <td>${
        s.compliant
          ? '<span class="badge ok">OK</span>'
          : '<span class="badge warn">Below Minimum</span>'
      }</td>
    `;
    tbody.appendChild(tr);
  });
}

let chartInstances = [];
const BAR_HEIGHT_PX = 22;

function colorFor(flagged) {
  return flagged ? "#b42318" : "#1a7f4e";
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "-");
}

function studentsForTeam(team) {
  let students = allData.teams[team]?.students || [];
  if (activeMentor !== "All") {
    students = students.filter((s) => s.mentor === activeMentor);
  }
  return [...students].sort((a, b) => (a.name < b.name ? 1 : -1));
}

function renderCharts() {
  chartInstances.forEach((c) => c.destroy());
  chartInstances = [];

  const container = document.getElementById("charts-container");
  container.innerHTML = "";

  const teams =
    activeTeam === "All Teams" ? Object.keys(allData.teams) : [activeTeam];

  teams.forEach((team) => {
    const students = studentsForTeam(team);
    if (students.length === 0) return;

    const labels = students.map((s) => s.name);
    const chartHeight = Math.max(students.length * BAR_HEIGHT_PX, 120);

    const section = document.createElement("section");
    section.className = "charts";
    section.innerHTML = `
      <div class="chart-card">
        <h2>${team} — Avg Weekly Hours <span class="chart-sub">(minimum ${allData.min_weekly_hours} hrs/week)</span></h2>
        <div class="chart-scroll" style="height:${chartHeight}px">
          <canvas id="hours-chart-${slug(team)}"></canvas>
        </div>
      </div>
      <div class="chart-card">
        <h2>${team} — Total Shifts (30 Days) <span class="chart-sub">(minimum ${allData.min_shifts_30_days} shifts)</span></h2>
        <div class="chart-scroll" style="height:${chartHeight}px">
          <canvas id="shifts-chart-${slug(team)}"></canvas>
        </div>
      </div>
    `;
    container.appendChild(section);

    chartInstances.push(
      buildChart(`hours-chart-${slug(team)}`, {
        labels,
        values: students.map((s) => s.avg_weekly_hours),
        flags: students.map((s) => s.under_hours),
        threshold: allData.min_weekly_hours,
        valueLabel: "Avg weekly hours",
        thresholdLabel: `Minimum (${allData.min_weekly_hours} hrs/week)`,
      })
    );

    chartInstances.push(
      buildChart(`shifts-chart-${slug(team)}`, {
        labels,
        values: students.map((s) => s.total_shifts),
        flags: students.map((s) => s.under_shifts),
        threshold: allData.min_shifts_30_days,
        valueLabel: "Total shifts (30 days)",
        thresholdLabel: `Minimum (${allData.min_shifts_30_days} shifts)`,
      })
    );
  });
}

function buildChart(canvasId, cfg) {
  const canvas = document.getElementById(canvasId);

  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: cfg.labels,
      datasets: [
        {
          label: cfg.valueLabel,
          data: cfg.values,
          backgroundColor: cfg.flags.map(colorFor),
          borderRadius: 3,
        },
        {
          type: "line",
          label: cfg.thresholdLabel,
          data: cfg.labels.map(() => cfg.threshold),
          borderColor: "#6b7280",
          borderDash: [6, 4],
          borderWidth: 2,
          pointRadius: 0,
          xAxisID: "x",
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { position: "top" },
      },
      scales: {
        x: { beginAtZero: true },
        y: { ticks: { autoSkip: false } },
      },
    },
  });
}

function renderShiftEditsTables() {
  const container = document.getElementById("shift-edits-tables");
  if (!container) return;
  container.innerHTML = "";

  const teams =
    activeTeam === "All Teams" ? Object.keys(shiftEditsData.teams) : [activeTeam];

  teams.forEach((team) => {
    const teamData = shiftEditsData.teams[team];
    if (!teamData) return;
    const students = teamData.students;

    const section = document.createElement("section");
    section.className = "edits-table-section";
    section.innerHTML = `
      <h3>${team}</h3>
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Self-Adjustments</th>
            <th>Self-Added Shifts</th>
            <th>Total Edits</th>
            <th>Edits %</th>
          </tr>
        </thead>
        <tbody>
          ${students
            .map(
              (s) => `
            <tr>
              <td>${s.name}</td>
              <td>${s.self_adjustments}</td>
              <td>${s.self_added_shifts}</td>
              <td>${s.total_edits}</td>
              <td class="${s.flagged ? "flagged-cell" : ""}">${s.edits_pct}%</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `;
    container.appendChild(section);
  });
}

loadData();
