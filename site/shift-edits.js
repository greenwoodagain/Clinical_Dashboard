let shiftEditsData = { teams: {} };

async function loadData() {
  const res = await fetch("shift_edits.json", { cache: "no-store" });
  shiftEditsData = await res.json();
  renderShiftEdits();
}

function renderShiftEdits() {
  const container = document.getElementById("shift-edits-tables");
  container.innerHTML = "";

  Object.keys(shiftEditsData.teams).forEach((team) => {
    const students = shiftEditsData.teams[team].students;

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
