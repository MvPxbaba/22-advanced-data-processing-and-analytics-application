// main script for index.html

import { SAMPLE_RECORDS } from './data.js';
import { createDataStore, getNextStatus } from './processor.js';
import {
  renderStatusBanner,
  renderSummaryCards,
  renderCacheInfo,
  renderCategoryStats,
  renderStatusDistribution,
  populateSelect,
  renderSortHeaders,
  renderTable,
  renderPagination,
  renderBatchOutput,
  renderBenchmarkOutput,
  renderRuntimeNotes
} from './ui.js';

const store = createDataStore(SAMPLE_RECORDS);

// UI filter, sort and page state
const state = {
  search: '',
  category: 'ALL',
  status: 'ALL',
  assignedUser: 'ALL',
  priority: 'ALL',
  sortBy: 'id',
  sortDir: 'asc',
  page: 1,
  pageSize: 10
};

let batchGen = store.getBatchGenerator(10);

const el = {
  statusBanner: document.getElementById('status-banner'),
  summaryCards: document.getElementById('summary-cards'),
  cacheInfo: document.getElementById('cache-info'),
  uniqueSummary: document.getElementById('unique-summary'),
  categoryStats: document.getElementById('category-stats'),
  statusDistribution: document.getElementById('status-distribution'),
  searchInput: document.getElementById('search-input'),
  filterCategory: document.getElementById('filter-category'),
  filterStatus: document.getElementById('filter-status'),
  filterUser: document.getElementById('filter-user'),
  filterPriority: document.getElementById('filter-priority'),
  sortHeaders: document.querySelectorAll('.sort-header'),
  dedupeField: document.getElementById('dedupe-field'),
  btnDedupe: document.getElementById('btn-dedupe'),
  btnClearFilters: document.getElementById('btn-clear-filters'),
  btnEmptyTest: document.getElementById('btn-empty-test'),
  btnResetData: document.getElementById('btn-reset-data'),
  tableBody: document.getElementById('table-body'),
  emptyState: document.getElementById('empty-state'),
  paginationBar: document.getElementById('pagination-bar'),
  btnNextBatch: document.getElementById('btn-next-batch'),
  btnResetBatch: document.getElementById('btn-reset-batch'),
  batchOutput: document.getElementById('batch-output'),
  benchmarkScale: document.getElementById('benchmark-scale'),
  btnRunBenchmark: document.getElementById('btn-run-benchmark'),
  benchmarkOutput: document.getElementById('benchmark-output'),
  runtimeNotes: document.getElementById('runtime-notes')
};

// delay rapid typing so we do not re-query on every keystroke
function debounce(fn, delay = 150) {
  let timerId = null;
  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn(...args), delay);
  };
}

// rebuild dropdowns and generator whenever the underlying dataset changes
function syncFilterDropdowns() {
  const options = store.getFilterOptions();
  populateSelect(el.filterCategory, options.category, 'All Categories');
  populateSelect(el.filterStatus, options.status, 'All Statuses');
  populateSelect(el.filterUser, options.assignedUser, 'All Users');
  populateSelect(el.filterPriority, options.priority, 'All Priorities');
  el.uniqueSummary.textContent = `${options.assignedUser.size} unique users`;
}

function resetBatchViewer() {
  batchGen = store.getBatchGenerator(10);
  renderBatchOutput(el.batchOutput, null);
}

function renderDashboard() {
  const result = store.query(state);
  const options = store.getFilterOptions();

  state.page = result.pagination.page;

  renderSummaryCards(el.summaryCards, result.summary, result.strategy, options.assignedUser.size);
  renderCacheInfo(el.cacheInfo, result.cacheInfo);
  renderCategoryStats(el.categoryStats, result.summary.categoryStats);
  renderStatusDistribution(el.statusDistribution, result.summary.statusDistribution);

  renderSortHeaders(el.sortHeaders, state.sortBy, state.sortDir);
  renderTable(el.tableBody, result.rows, el.emptyState, handleCycleStatus, store.getMeta);
  renderPagination(el.paginationBar, result.pagination, (nextPage) => {
    state.page = nextPage;
    renderDashboard();
  });

  renderRuntimeNotes(
    el.runtimeNotes,
    store.getSymbolDemo(),
    store.getIteratorPreview(5),
    store.getWeakMapDemo()
  );
}

function handleCycleStatus(recordId, currentStatus) {
  const nextStatus = getNextStatus(currentStatus);
  const outcome = store.updateStatus(recordId, nextStatus);
  if (outcome.updated) {
    syncFilterDropdowns();
    resetBatchViewer();
    renderStatusBanner(
      el.statusBanner,
      `Updated ${recordId} immutably: ${outcome.previousStatus} -> ${outcome.newStatus}. Cache invalidated (v${store.getVersion()}).`
    );
    renderDashboard();
  }
}

function resetFilters() {
  state.search = '';
  state.category = 'ALL';
  state.status = 'ALL';
  state.assignedUser = 'ALL';
  state.priority = 'ALL';
  state.sortBy = 'id';
  state.sortDir = 'asc';
  state.page = 1;

  el.searchInput.value = '';
  el.filterCategory.value = 'ALL';
  el.filterStatus.value = 'ALL';
  el.filterUser.value = 'ALL';
  el.filterPriority.value = 'ALL';
}

function handleFilterChange(key, value) {
  state[key] = value;
  state.page = 1;
  renderDashboard();
}

function handleHeaderSort(clickedField) {
  if (state.sortBy === clickedField) {
    state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
  } else {
    state.sortBy = clickedField;
    state.sortDir = 'asc';
  }
  state.page = 1;
  renderDashboard();
}

function handleDedupe() {
  const field = el.dedupeField.value;
  const outcome = store.deduplicateBy(field);
  state.page = 1;
  syncFilterDropdowns();
  resetBatchViewer();
  renderStatusBanner(
    el.statusBanner,
    `Deduplicated by ${field}: removed ${outcome.removedCount} duplicate(s), ${outcome.remainingCount} remaining.`
  );
  renderDashboard();
}

function handleEmptyTest() {
  store.clearAll();
  resetFilters();
  syncFilterDropdowns();
  resetBatchViewer();
  renderStatusBanner(el.statusBanner, 'Loaded empty dataset to verify safe handling.');
  renderDashboard();
}

function handleResetData() {
  const info = store.reset();
  resetFilters();
  syncFilterDropdowns();
  resetBatchViewer();
  renderStatusBanner(el.statusBanner, `Restored ${info.loaded} sample records.`);
  renderDashboard();
}

function handleNextBatch() {
  const step = batchGen.next();
  if (step.done) {
    const msg = store.getTotalCount() === 0
      ? 'No records available to iterate.'
      : 'All batches consumed. Click Restart to run again.';
    renderBatchOutput(el.batchOutput, { done: true, message: msg });
    return;
  }
  renderBatchOutput(el.batchOutput, { done: false, ...step.value });
}

function handleBenchmark() {
  const useLargeDataset = Boolean(el.benchmarkScale && el.benchmarkScale.checked);
  const result = store.runLookupBenchmark(1000, useLargeDataset);
  renderBenchmarkOutput(el.benchmarkOutput, result);
}

function bindEvents() {
  const debouncedSearch = debounce((value) => handleFilterChange('search', value), 150);

  el.searchInput.addEventListener('input', (event) => {
    debouncedSearch(event.target.value);
  });

  el.filterCategory.addEventListener('change', (event) => handleFilterChange('category', event.target.value));
  el.filterStatus.addEventListener('change', (event) => handleFilterChange('status', event.target.value));
  el.filterUser.addEventListener('change', (event) => handleFilterChange('assignedUser', event.target.value));
  el.filterPriority.addEventListener('change', (event) => handleFilterChange('priority', event.target.value));

  // toggle sort order on same column, otherwise start ascending
  for (const headerBtn of el.sortHeaders) {
    headerBtn.addEventListener('click', () => handleHeaderSort(headerBtn.dataset.sort));
  }

  el.btnClearFilters.addEventListener('click', () => {
    resetFilters();
    renderStatusBanner(el.statusBanner, 'Filters cleared.');
    renderDashboard();
  });

  el.btnDedupe.addEventListener('click', handleDedupe);
  el.btnEmptyTest.addEventListener('click', handleEmptyTest);
  el.btnResetData.addEventListener('click', handleResetData);
  el.btnNextBatch.addEventListener('click', handleNextBatch);
  el.btnResetBatch.addEventListener('click', resetBatchViewer);
  el.btnRunBenchmark.addEventListener('click', handleBenchmark);
}

// initial page load
syncFilterDropdowns();
renderBatchOutput(el.batchOutput, null);
renderBenchmarkOutput(el.benchmarkOutput, null);
renderDashboard();
bindEvents();
