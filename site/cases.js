const ALL_STUDENTS_LABEL = "All Students";

let allData = { teams: {}, case_types: [] };
let activeTeam = ALL_STUDENTS_LABEL;
let activeMentor = "All";

async function loadData() {
  const res = await fetch("cases.json", { cache: "no-store" });
  allData = await res.json();
  renderGeneratedAt();
  renderTeamTabs();
  renderMentorTabs();
  renderCharts();
  setupMentorToggle();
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
      renderCharts();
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
  })}`;
}

function renderTeamTabs() {
  const nav = document.getElementById("team-tabs");
  nav.innerHTML = "";
  const teams = [ALL_STUDENTS_LABEL, ...Object.keys(allData.teams)];
  teams.forEach((team) => {
    const btn = document.createElement("button");
    btn.className = "tab-btn" + (team === activeTeam ? " active" : "");
    btn.textContent = team;
    btn.onclick = () => {
      activeTeam = team;
      activeMentor = "All";
      renderTeamTabs();
      renderMentorTabs();
      renderCharts();
    };
    nav.appendChild(btn);
  });
}

function mentorsForActiveTeam() {
  if (activeTeam === ALL_STUDENTS_LABEL) {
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
      renderCharts();
    };
    nav.appendChild(btn);
  });
}

function studentsForTeam(team) {
  let students = allData.teams[team]?.students || [];
  if (activeMentor !== "All") {
    students = students.filter((s) => s.mentor === activeMentor);
  }
  return [...students].sort((a, b) => (a.name < b.name ? 1 : -1));
}

function colorForCase(actual, required, preferred) {
  if (actual >= preferred) return "#2b59c3"; // preferred/recommended met
  if (actual >= required) return "#1a7f4e"; // required met
  return "#b42318"; // neither met
}

let chartInstances = [];
const BAR_HEIGHT_PX = 22;

function renderCharts() {
  chartInstances.forEach((c) => c.destroy());
  chartInstances = [];

  const container = document.getElementById("cases-charts-container");
  container.innerHTML = "";

  const teams =
    activeTeam === ALL_STUDENTS_LABEL ? Object.keys(allData.teams) : [activeTeam];

  allData.case_types.forEach((caseType) => {
    const section = document.createElement("section");
    section.className = "charts";

    teams.forEach((team) => {
      const teamData = allData.teams[team];
      if (!teamData) return;

      const thresholds = teamData.thresholds[caseType];
      const students = studentsForTeam(team);
      if (students.length === 0) return;

      const labels = students.map((s) => s.name);
      const values = students.map((s) => s.cases[caseType] ?? 0);
      const chartHeight = Math.max(students.length * BAR_HEIGHT_PX, 120);

      const card = document.createElement("div");
      card.className = "chart-card";
      card.innerHTML = `
        <h2>${team} — ${caseType}
          <span class="chart-sub">(required ${thresholds.required}, preferred ${thresholds.preferred})</span>
        </h2>
        <div class="chart-scroll" style="height:${chartHeight}px">
          <canvas></canvas>
        </div>
      `;
      section.appendChild(card);

      const canvas = card.querySelector("canvas");
      chartInstances.push(
        buildChart(canvas, {
          labels,
          values,
          colors: values.map((v) => colorForCase(v, thresholds.required, thresholds.preferred)),
          required: thresholds.required,
          preferred: thresholds.preferred,
        })
      );
    });

    if (section.children.length > 0) {
      container.appendChild(section);
    }
  });
}

function buildChart(canvas, cfg) {
  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: cfg.labels,
      datasets: [
        {
          label: "Actual",
          data: cfg.values,
          backgroundColor: cfg.colors,
          borderRadius: 3,
        },
        {
          type: "line",
          label: `Required (${cfg.required})`,
          data: cfg.labels.map(() => cfg.required),
          borderColor: "#6b7280",
          borderDash: [6, 4],
          borderWidth: 2,
          pointRadius: 0,
        },
        {
          type: "line",
          label: `Preferred (${cfg.preferred})`,
          data: cfg.labels.map(() => cfg.preferred),
          borderColor: "#2b59c3",
          borderDash: [2, 2],
          borderWidth: 2,
          pointRadius: 0,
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

loadData();
