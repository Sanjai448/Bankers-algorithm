const processCountInput = document.getElementById("processCount");
const resourceCountInput = document.getElementById("resourceCount");
const generateTablesBtn = document.getElementById("generateTablesBtn");
const loadSampleBtn = document.getElementById("loadSampleBtn");

const matrixSection = document.getElementById("matrixSection");
const requestSection = document.getElementById("requestSection");
const resultSection = document.getElementById("resultSection");

const totalContainer = document.getElementById("totalContainer");
const allocationContainer = document.getElementById("allocationContainer");
const maximumContainer = document.getElementById("maximumContainer");

const needBtn = document.getElementById("needBtn");
const safeBtn = document.getElementById("safeBtn");
const resetBtn = document.getElementById("resetBtn");

const errorMessage = document.getElementById("errorMessage");

const requestProcess = document.getElementById("requestProcess");
const requestVectorContainer = document.getElementById("requestVectorContainer");
const simulateRequestBtn = document.getElementById("simulateRequestBtn");
const requestResult = document.getElementById("requestResult");

const availablePanel = document.getElementById("availablePanel");
const needPanel = document.getElementById("needPanel");
const sequencePanel = document.getElementById("sequencePanel");
const statePanel = document.getElementById("statePanel");
const stepsPanel = document.getElementById("stepsPanel");

let currentProcesses = 0;
let currentResources = 0;

generateTablesBtn.addEventListener("click", handleGenerateTables);
loadSampleBtn.addEventListener("click", handleLoadSampleData);
needBtn.addEventListener("click", handleGenerateNeed);
safeBtn.addEventListener("click", handleFindSafeSequence);
resetBtn.addEventListener("click", handleReset);
simulateRequestBtn.addEventListener("click", handleSimulateRequest);

document.addEventListener("input", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.type === "number") {
    sanitizeInput(target);
  }
});

function handleGenerateTables() {
  clearMessages();
  clearResults();

  const processes = parsePositiveInt(processCountInput.value, "Number of Processes");
  const resources = parsePositiveInt(resourceCountInput.value, "Number of Resource Types");
  if (!processes || !resources) {
    return;
  }

  currentProcesses = processes;
  currentResources = resources;

  totalContainer.innerHTML = buildTotalTable(resources);
  allocationContainer.innerHTML = buildMatrixTable("Allocation Matrix", "alloc", processes, resources);
  maximumContainer.innerHTML = buildMatrixTable("Maximum Matrix", "max", processes, resources);
  matrixSection.classList.remove("hidden");

  buildRequestControls(processes, resources);
  requestSection.classList.remove("hidden");
}

function handleLoadSampleData() {
  clearMessages();
  clearResults();

  const sample = {
    processes: 5,
    resources: 3,
    total: [10, 5, 7],
    allocation: [
      [0, 1, 0],
      [2, 0, 0],
      [3, 0, 2],
      [2, 1, 1],
      [0, 0, 2]
    ],
    maximum: [
      [7, 5, 3],
      [3, 2, 2],
      [9, 0, 2],
      [2, 2, 2],
      [4, 3, 3]
    ],
    request: {
      process: 1,
      vector: [1, 0, 2]
    }
  };

  processCountInput.value = String(sample.processes);
  resourceCountInput.value = String(sample.resources);

  handleGenerateTables();

  try {
    writeVector("total", sample.total);
    writeMatrix("alloc", sample.allocation);
    writeMatrix("max", sample.maximum);

    requestProcess.value = String(sample.request.process);
    writeVector("req", sample.request.vector);

    handleGenerateNeed();
    requestResult.textContent = "Sample data loaded. Click 'Find Safe Sequence' to run full safety check.";
  } catch (err) {
    showError(err.message);
  }
}

function handleGenerateNeed() {
  clearMessages();
  clearResults(false);

  try {
    validateGeneratedState();
    const allocation = readMatrix("alloc", currentProcesses, currentResources);
    const maximum = readMatrix("max", currentProcesses, currentResources);

    const need = calculateNeed(allocation, maximum, currentProcesses, currentResources);
    const available = calculateAvailable(
      readVector("total", currentResources, "Total"),
      allocation,
      currentProcesses,
      currentResources
    );

    renderAvailable(available);
    renderNeed(need, currentProcesses, currentResources);
    renderState("Need matrix generated. Click 'Find Safe Sequence' to run safety check.", true);
    resultSection.classList.remove("hidden");
  } catch (err) {
    showError(err.message);
  }
}

function handleFindSafeSequence() {
  clearMessages();

  try {
    validateGeneratedState();
    const allocation = readMatrix("alloc", currentProcesses, currentResources);
    const maximum = readMatrix("max", currentProcesses, currentResources);
    const total = readVector("total", currentResources, "Total");

    const need = calculateNeed(allocation, maximum, currentProcesses, currentResources);
    const available = calculateAvailable(total, allocation, currentProcesses, currentResources);

    const result = bankersSafetyCheck(allocation, need, available, currentProcesses, currentResources);

    renderAvailable(available);
    renderNeed(need, currentProcesses, currentResources);
    renderSafeSequence(result.safeSequence, result.isSafe);
    renderState(
      result.isSafe ? "System is in Safe State" : "System is in Unsafe State",
      result.isSafe
    );
    renderSteps(result.steps, result.unfinished);
    resultSection.classList.remove("hidden");
  } catch (err) {
    showError(err.message);
  }
}

function handleSimulateRequest() {
  clearMessages();
  requestResult.textContent = "";

  try {
    validateGeneratedState();

    const allocation = readMatrix("alloc", currentProcesses, currentResources);
    const maximum = readMatrix("max", currentProcesses, currentResources);
    const total = readVector("total", currentResources, "Total");

    const need = calculateNeed(allocation, maximum, currentProcesses, currentResources);
    const available = calculateAvailable(total, allocation, currentProcesses, currentResources);

    const processId = Number(requestProcess.value);
    if (!Number.isInteger(processId) || processId < 0 || processId >= currentProcesses) {
      throw new Error("Please select a valid process for request simulation.");
    }

    const request = readVector("req", currentResources, "Request");

    for (let j = 0; j < currentResources; j++) {
      if (request[j] > need[processId][j]) {
        throw new Error(`Request exceeds Need for resource R${j}.`);
      }
      if (request[j] > available[j]) {
        throw new Error(`Request exceeds Available for resource R${j}.`);
      }
    }

    const tempAvailable = available.map((value, j) => value - request[j]);
    const tempAllocation = allocation.map((row) => [...row]);
    const tempNeed = need.map((row) => [...row]);

    for (let j = 0; j < currentResources; j++) {
      tempAllocation[processId][j] += request[j];
      tempNeed[processId][j] -= request[j];
    }

    const safety = bankersSafetyCheck(
      tempAllocation,
      tempNeed,
      tempAvailable,
      currentProcesses,
      currentResources
    );

    requestResult.textContent = safety.isSafe
      ? `Request can be granted. Safe sequence after grant: ${formatSequence(safety.safeSequence)}`
      : "Request cannot be granted immediately because it leads to an unsafe state.";
  } catch (err) {
    showError(err.message);
  }
}

function handleReset() {
  totalContainer.innerHTML = "";
  allocationContainer.innerHTML = "";
  maximumContainer.innerHTML = "";
  matrixSection.classList.add("hidden");

  requestSection.classList.add("hidden");
  requestVectorContainer.innerHTML = "";
  requestProcess.innerHTML = "";
  requestResult.textContent = "";

  clearResults();
  clearMessages();

  currentProcesses = 0;
  currentResources = 0;
}

function validateGeneratedState() {
  if (currentProcesses <= 0 || currentResources <= 0) {
    throw new Error("Generate tables first.");
  }
}

function parsePositiveInt(value, label) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    showError(`${label} must be a positive integer.`);
    return null;
  }
  return parsed;
}

function sanitizeInput(inputElement) {
  if (inputElement.value === "") {
    return;
  }
  const value = Number(inputElement.value);
  if (!Number.isFinite(value) || value < 0) {
    inputElement.value = "0";
  } else {
    inputElement.value = String(Math.floor(value));
  }
}

function buildTotalTable(resources) {
  let html = "<h3>Total Resource Instances</h3>";
  html += "<div class='table-wrap'><table><thead><tr>";

  for (let j = 0; j < resources; j++) {
    html += `<th>R${j}</th>`;
  }

  html += "</tr></thead><tbody><tr>";

  for (let j = 0; j < resources; j++) {
    html += `<td><input type='number' min='0' step='1' id='total-${j}' value='0' /></td>`;
  }

  html += "</tr></tbody></table></div>";
  return html;
}

function buildMatrixTable(title, prefix, processes, resources) {
  let html = `<h3>${title}</h3>`;
  html += "<div class='table-wrap'><table><thead><tr><th>Process</th>";

  for (let j = 0; j < resources; j++) {
    html += `<th>R${j}</th>`;
  }

  html += "</tr></thead><tbody>";

  for (let i = 0; i < processes; i++) {
    html += `<tr><td>P${i}</td>`;
    for (let j = 0; j < resources; j++) {
      html += `<td><input type='number' min='0' step='1' id='${prefix}-${i}-${j}' value='0' /></td>`;
    }
    html += "</tr>";
  }

  html += "</tbody></table></div>";
  return html;
}

function buildRequestControls(processes, resources) {
  requestProcess.innerHTML = "";

  for (let i = 0; i < processes; i++) {
    const option = document.createElement("option");
    option.value = String(i);
    option.textContent = `P${i}`;
    requestProcess.appendChild(option);
  }

  let html = "<h3>Request Vector</h3>";
  html += "<div class='table-wrap'><table><thead><tr>";

  for (let j = 0; j < resources; j++) {
    html += `<th>R${j}</th>`;
  }

  html += "</tr></thead><tbody><tr>";

  for (let j = 0; j < resources; j++) {
    html += `<td><input type='number' min='0' step='1' id='req-${j}' value='0' /></td>`;
  }

  html += "</tr></tbody></table></div>";
  requestVectorContainer.innerHTML = html;
}

function writeVector(prefix, values) {
  for (let j = 0; j < values.length; j++) {
    const cell = document.getElementById(`${prefix}-${j}`);
    if (!(cell instanceof HTMLInputElement)) {
      throw new Error(`Missing input for ${prefix.toUpperCase()} at R${j}.`);
    }
    cell.value = String(values[j]);
  }
}

function writeMatrix(prefix, matrix) {
  for (let i = 0; i < matrix.length; i++) {
    for (let j = 0; j < matrix[i].length; j++) {
      const cell = document.getElementById(`${prefix}-${i}-${j}`);
      if (!(cell instanceof HTMLInputElement)) {
        throw new Error(`Missing input for ${prefix.toUpperCase()} at P${i}, R${j}.`);
      }
      cell.value = String(matrix[i][j]);
    }
  }
}

function readMatrix(prefix, processes, resources) {
  const matrix = [];

  for (let i = 0; i < processes; i++) {
    const row = [];
    for (let j = 0; j < resources; j++) {
      const cell = document.getElementById(`${prefix}-${i}-${j}`);
      if (!(cell instanceof HTMLInputElement)) {
        throw new Error(`Missing input for ${prefix.toUpperCase()} at P${i}, R${j}. Regenerate tables and try again.`);
      }
      if (cell.value === "") {
        throw new Error(`Value required for ${prefix.toUpperCase()} at P${i}, R${j}.`);
      }
      const value = Number(cell.value);
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`Invalid ${prefix.toUpperCase()} value at P${i}, R${j}. Use non-negative integers.`);
      }
      row.push(value);
    }
    matrix.push(row);
  }

  return matrix;
}

function readVector(prefix, resources, label) {
  const vector = [];

  for (let j = 0; j < resources; j++) {
    const cell = document.getElementById(`${prefix}-${j}`);
    if (!(cell instanceof HTMLInputElement)) {
      throw new Error(`Missing input for ${label} at R${j}. Regenerate tables and try again.`);
    }
    if (cell.value === "") {
      throw new Error(`${label} value required at R${j}.`);
    }
    const value = Number(cell.value);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`Invalid ${label} value at R${j}. Use non-negative integers.`);
    }
    vector.push(value);
  }

  return vector;
}

function calculateNeed(allocation, maximum, processes, resources) {
  const need = [];

  for (let i = 0; i < processes; i++) {
    const row = [];
    for (let j = 0; j < resources; j++) {
      const required = maximum[i][j] - allocation[i][j];
      if (required < 0) {
        throw new Error(`Maximum must be greater than or equal to Allocation at P${i}, R${j}.`);
      }
      row.push(required);
    }
    need.push(row);
  }

  return need;
}

function calculateAvailable(total, allocation, processes, resources) {
  const allocatedSum = Array(resources).fill(0);

  for (let i = 0; i < processes; i++) {
    for (let j = 0; j < resources; j++) {
      allocatedSum[j] += allocation[i][j];
    }
  }

  const available = [];
  for (let j = 0; j < resources; j++) {
    const value = total[j] - allocatedSum[j];
    if (value < 0) {
      throw new Error(
        `Total instances for R${j} are less than the sum of allocations. Increase total or reduce allocations.`
      );
    }
    available.push(value);
  }

  return available;
}

function bankersSafetyCheck(allocation, need, available, processes, resources) {
  const work = [...available];
  const finish = Array(processes).fill(false);
  const safeSequence = [];
  const steps = [];

  let progress = true;

  while (safeSequence.length < processes && progress) {
    progress = false;

    for (let i = 0; i < processes; i++) {
      if (finish[i]) {
        continue;
      }

      const canRun = need[i].every((required, j) => required <= work[j]);
      if (!canRun) {
        continue;
      }

      const workBefore = [...work];
      for (let j = 0; j < resources; j++) {
        work[j] += allocation[i][j];
      }

      finish[i] = true;
      safeSequence.push(i);
      progress = true;

      steps.push({
        process: i,
        workBefore,
        need: [...need[i]],
        allocation: [...allocation[i]],
        workAfter: [...work]
      });
    }
  }

  const isSafe = finish.every(Boolean);
  const unfinished = [];
  finish.forEach((done, index) => {
    if (!done) {
      unfinished.push(index);
    }
  });

  return { isSafe, safeSequence, steps, unfinished };
}

function renderAvailable(available) {
  let html = "<h3>Available Resources</h3>";
  html += "<div class='table-wrap'><table><thead><tr>";

  for (let j = 0; j < available.length; j++) {
    html += `<th>R${j}</th>`;
  }

  html += "</tr></thead><tbody><tr>";
  for (const value of available) {
    html += `<td>${value}</td>`;
  }
  html += "</tr></tbody></table></div>";

  availablePanel.innerHTML = html;
}

function renderNeed(need, processes, resources) {
  let html = "<h3>Need Matrix (Max - Allocation)</h3>";
  html += "<div class='table-wrap'><table><thead><tr><th>Process</th>";

  for (let j = 0; j < resources; j++) {
    html += `<th>R${j}</th>`;
  }

  html += "</tr></thead><tbody>";

  for (let i = 0; i < processes; i++) {
    html += `<tr><td>P${i}</td>`;
    for (let j = 0; j < resources; j++) {
      html += `<td>${need[i][j]}</td>`;
    }
    html += "</tr>";
  }

  html += "</tbody></table></div>";
  needPanel.innerHTML = html;
}

function renderSafeSequence(sequence, isSafe) {
  if (!sequence.length) {
    sequencePanel.innerHTML = "<h3>Safe Sequence</h3><p class='hint'>No process can be executed from the current state.</p>";
    return;
  }

  const chips = sequence.map((id) => `<span class='chip'>P${id}</span>`).join("<span>→</span>");
  sequencePanel.innerHTML = `<h3>Safe Sequence</h3><div class='sequence'>${chips}</div>`;

  if (!isSafe) {
    sequencePanel.innerHTML += "<p class='hint'>Sequence is partial because the system becomes blocked.</p>";
  }
}

function renderState(message, isSafe) {
  statePanel.innerHTML = `<div class='state ${isSafe ? "safe" : "unsafe"}'>${message}</div>`;
}

function renderSteps(steps, unfinished) {
  stepsPanel.innerHTML = "<h3>Step-by-Step Execution</h3>";

  if (!steps.length) {
    stepsPanel.innerHTML += "<div class='step'>No executable process found in the first pass.</div>";
    return;
  }

  steps.forEach((step, index) => {
    const html = [
      `<strong>Step ${index + 1}</strong>`,
      `Selected: P${step.process}`,
      `Need[P${step.process}]: [${step.need.join(", ")}]`,
      `Work before: [${step.workBefore.join(", ")}]`,
      `Allocation released: [${step.allocation.join(", ")}]`,
      `Work after: [${step.workAfter.join(", ")}]`
    ].join("<br>");

    stepsPanel.innerHTML += `<div class='step'>${html}</div>`;
  });

  if (unfinished.length) {
    stepsPanel.innerHTML += `<div class='step'><strong>Unfinished Processes:</strong> ${unfinished
      .map((pid) => `P${pid}`)
      .join(", ")}</div>`;
  }
}

function formatSequence(sequence) {
  return sequence.map((pid) => `P${pid}`).join(" → ");
}

function clearResults(hide = true) {
  availablePanel.innerHTML = "";
  needPanel.innerHTML = "";
  sequencePanel.innerHTML = "";
  statePanel.innerHTML = "";
  stepsPanel.innerHTML = "";

  if (hide) {
    resultSection.classList.add("hidden");
  }
}

function clearMessages() {
  errorMessage.textContent = "";
}

function showError(message) {
  errorMessage.textContent = message;
}
