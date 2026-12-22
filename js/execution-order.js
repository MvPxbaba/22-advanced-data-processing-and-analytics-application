// logs sync, microtask and macrotask order on the page and console

const logList = document.getElementById('execution-log');
const emptyState = document.getElementById('demo-empty-state');
const btnRun = document.getElementById('btn-run-demo');
const btnClear = document.getElementById('btn-clear-demo');

// run id prevents old timer callbacks from writing after Clear or re-run
let stepCounter = 0;
let startTime = 0;
let activeRunId = 0;

function clearOutput() {
  activeRunId += 1;
  stepCounter = 0;
  while (logList.firstChild) {
    logList.removeChild(logList.firstChild);
  }
  emptyState.hidden = false;
  btnRun.disabled = false;
}

function recordStep(runId, queueType, label) {
  if (runId !== activeRunId) {
    return;
  }

  stepCounter += 1;
  const elapsed = (performance.now() - startTime).toFixed(2);
  emptyState.hidden = true;

  const item = document.createElement('li');
  item.className = 'execution-item';

  const numberEl = document.createElement('span');
  numberEl.className = 'step-number';
  numberEl.textContent = `${stepCounter}.`;

  const badgeEl = document.createElement('span');
  badgeEl.className = queueType === 'Microtask' ? 'badge badge-accent' : 'badge';
  badgeEl.textContent = queueType;

  const labelEl = document.createElement('span');
  labelEl.textContent = label;

  const timeEl = document.createElement('span');
  timeEl.className = 'step-time';
  timeEl.textContent = `+${elapsed} ms`;

  item.appendChild(numberEl);
  item.appendChild(badgeEl);
  item.appendChild(labelEl);
  item.appendChild(timeEl);
  logList.appendChild(item);

  console.log(`${stepCounter}. [${queueType}] ${label} (+${elapsed} ms)`);
}

function runDemo() {
  clearOutput();
  const runId = activeRunId;
  startTime = performance.now();
  btnRun.disabled = true;

  console.clear();
  // schedule microtasks and timers, then let the call stack finish first
  recordStep(runId, 'Sync', 'Start of script (call stack)');

  setTimeout(() => {
    recordStep(runId, 'Macrotask', 'setTimeout(0) callback');
  }, 0);

  Promise.resolve().then(() => {
    recordStep(runId, 'Microtask', 'Promise.resolve().then() callback');

  // microtask inside Promise still runs before setTimeout(0)
    queueMicrotask(() => {
      recordStep(runId, 'Microtask', 'Nested queueMicrotask() inside Promise');
    });
  });

  queueMicrotask(() => {
    recordStep(runId, 'Microtask', 'queueMicrotask() callback');
  });

  setTimeout(() => {
    recordStep(runId, 'Macrotask', 'setTimeout(20) callback');
    if (runId === activeRunId) {
      btnRun.disabled = false;
    }
  }, 20);

  recordStep(runId, 'Sync', 'End of script (call stack)');
}

btnRun.addEventListener('click', runDemo);
btnClear.addEventListener('click', clearOutput);
