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

// Percent of the required number, capped at 100 — once required is met the
// bar is flush right regardless of how far past required/preferred the
// student actually is (color carries that distinction instead).
function percentOfRequired(actual, required) {
  if (required <= 0) return 100;
  return Math.min(100, (actual / required) * 100);
}

let chartInstances = [];
const CHART_HEIGHT_PX = 620;

function renderCharts() {
  chartInstances.forEach((c) => c.destroy());
  chartInstances = [];

  const container = document.getElementById("cases-charts-container");
  container.innerHTML = "";

  const teams =
    activeTeam === ALL_STUDENTS_LABEL ? Object.keys(allData.teams) : [activeTeam];

  teams.forEach((team) => {
    const teamData = allData.teams[team];
    if (!teamData) return;

    const students = studentsForTeam(team);
    if (students.length === 0) return;

    const heading = document.createElement("h2");
    heading.className = "team-group-heading";
    heading.textContent = team;
    container.appendChild(heading);

    const section = document.createElement("section");
    section.className = "charts";

    students.forEach((student) => {
      const labels = allData.case_types;
      const percents = labels.map((caseType) => {
        const thresholds = teamData.thresholds[caseType];
        const actual = student.cases[caseType] ?? 0;
        return percentOfRequired(actual, thresholds.required);
      });
      const colors = labels.map((caseType) => {
        const thresholds = teamData.thresholds[caseType];
        const actual = student.cases[caseType] ?? 0;
        return colorForCase(actual, thresholds.required, thresholds.preferred);
      });
      const tooltipText = labels.map((caseType) => {
        const thresholds = teamData.thresholds[caseType];
        const actual = student.cases[caseType] ?? 0;
        return `${actual} actual (required ${thresholds.required}, preferred ${thresholds.preferred})`;
      });

      const card = document.createElement("div");
      card.className = "chart-card";
      card.innerHTML = `
        <h2>${student.name} <span class="chart-sub">${student.mentor}</span></h2>
        <div class="chart-scroll" style="height:${CHART_HEIGHT_PX}px">
          <canvas></canvas>
        </div>
      `;
      section.appendChild(card);

      const canvas = card.querySelector("canvas");
      chartInstances.push(
        buildChart(canvas, { labels, percents, colors, tooltipText })
      );
    });

    container.appendChild(section);
  });
}

function buildChart(canvas, cfg) {
  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: cfg.labels,
      datasets: [
        {
          label: "% of required",
          data: cfg.percents,
          backgroundColor: cfg.colors,
          borderRadius: 3,
        },
        {
          type: "line",
          label: "Required met (100%)",
          data: cfg.labels.map(() => 100),
          borderColor: "#6b7280",
          borderDash: [6, 4],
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
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (ctx.dataset.label !== "% of required") return ctx.dataset.label;
              return cfg.tooltipText[ctx.dataIndex];
            },
          },
        },
      },
      scales: {
        x: { min: 0, max: 100, ticks: { callback: (v) => `${v}%` } },
        y: { ticks: { autoSkip: false } },
      },
    },
  });
}

loadData();
