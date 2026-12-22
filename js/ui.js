// DOM rendering functions only

function clearElement(el) {
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text !== undefined && text !== null) {
    el.textContent = String(text);
  }
  return el;
}

// auto-hide toast after a few seconds or when clicked
let bannerTimer = null;

export function renderStatusBanner(el, message) {
  if (!el) {
    return;
  }

  if (bannerTimer) {
    clearTimeout(bannerTimer);
    bannerTimer = null;
  }

  if (!message) {
    el.hidden = true;
    el.textContent = '';
    return;
  }

  el.textContent = message;
  el.hidden = false;

  el.onclick = () => {
    if (bannerTimer) {
      clearTimeout(bannerTimer);
      bannerTimer = null;
    }
    el.hidden = true;
  };

  bannerTimer = setTimeout(() => {
    el.hidden = true;
    bannerTimer = null;
  }, 3500);
}

export function renderSummaryCards(container, summary, strategy, uniqueUsersCount) {
  clearElement(container);

  const cards = [
    {
      label: 'Total Records',
      value: summary.totalRecords,
      meta: strategy
    },
    {
      label: 'Total Value',
      value: summary.totalValue.toLocaleString(),
      meta: 'Sum of numeric values'
    },
    {
      label: 'Average Value',
      value: summary.averageValue.toLocaleString(),
      meta: 'Pure average calculation'
    },
    {
      label: 'Completion Rate',
      value: `${summary.completionRate}%`,
      meta: `${uniqueUsersCount} unique users (Set)`
    }
  ];

  for (const item of cards) {
    const card = createEl('article', 'card');
    card.appendChild(createEl('div', 'card-label', item.label));
    card.appendChild(createEl('div', 'card-value', item.value));
    card.appendChild(createEl('div', 'card-meta', item.meta));
    container.appendChild(card);
  }
}

export function renderCacheInfo(el, cacheInfo) {
  if (!el || !cacheInfo) {
    return;
  }
  const source = cacheInfo.fromCache ? 'hit' : 'miss';
  el.textContent = `Cache: ${source} (v${cacheInfo.version}, hits ${cacheInfo.hits}, misses ${cacheInfo.misses})`;
}

export function renderCategoryStats(container, categoryStats) {
  clearElement(container);

  if (!categoryStats || categoryStats.length === 0) {
    container.appendChild(createEl('p', 'empty-state', 'No category data available.'));
    return;
  }

  const maxCount = Math.max(...categoryStats.map((item) => item.count), 1);

  for (const item of categoryStats) {
    const row = createEl('div', 'stat-row');
    const top = createEl('div', 'stat-row-top');
    top.appendChild(createEl('span', '', item.category));
    top.appendChild(
      createEl('span', 'meta-text', `${item.count} records | avg ${item.averageValue} | done ${item.completedCount}`)
    );

    const track = createEl('div', 'stat-bar-track');
    const fill = createEl('div', 'stat-bar-fill');
    fill.style.width = `${Math.round((item.count / maxCount) * 100)}%`;
    track.appendChild(fill);

    row.appendChild(top);
    row.appendChild(track);
    container.appendChild(row);
  }
}

export function renderStatusDistribution(container, statusDist) {
  clearElement(container);

  if (!statusDist || statusDist.length === 0) {
    container.appendChild(createEl('p', 'empty-state', 'No status data available.'));
    return;
  }

  for (const item of statusDist) {
    const row = createEl('div', 'stat-row');
    const top = createEl('div', 'stat-row-top');
    top.appendChild(createEl('span', '', item.status));
    top.appendChild(createEl('span', 'meta-text', `${item.count} (${item.percent}%)`));

    const track = createEl('div', 'stat-bar-track');
    const fill = createEl('div', 'stat-bar-fill');
    fill.style.width = `${Math.max(item.percent, 2)}%`;
    track.appendChild(fill);

    row.appendChild(top);
    row.appendChild(track);
    container.appendChild(row);
  }
}

export function populateSelect(selectEl, valuesSet, allLabel) {
  if (!selectEl) {
    return;
  }

// keep dropdown selection if that option still exists after data changes
  const previous = selectEl.value || 'ALL';
  clearElement(selectEl);

  const allOption = createEl('option', '', allLabel);
  allOption.value = 'ALL';
  selectEl.appendChild(allOption);

  const sortedValues = valuesSet ? Array.from(valuesSet).sort((a, b) => a.localeCompare(b)) : [];
  for (const value of sortedValues) {
    const option = createEl('option', '', value);
    option.value = value;
    selectEl.appendChild(option);
  }

  selectEl.value = sortedValues.includes(previous) ? previous : 'ALL';
}

const STATUS_BADGE_CLASSES = {
  Completed: 'badge badge-completed',
  'In Progress': 'badge badge-in-progress',
  Pending: 'badge badge-pending',
  Blocked: 'badge badge-blocked'
};

// show active sort arrow and update aria-label for accessibility
export function renderSortHeaders(headerButtons, sortBy, sortDir) {
  if (!headerButtons) {
    return;
  }

  for (const btn of headerButtons) {
    const field = btn.dataset.sort;
    const isActive = field === sortBy;
    const arrowEl = btn.querySelector('.sort-arrow');

    btn.classList.toggle('is-sorted', isActive);
    btn.setAttribute(
      'aria-label',
      isActive
        ? `Sort by ${field}, currently ${sortDir === 'asc' ? 'ascending' : 'descending'}`
        : `Sort by ${field}`
    );

    if (arrowEl) {
      arrowEl.textContent = isActive ? (sortDir === 'asc' ? '▲' : '▼') : '↕';
    }
  }
}

export function renderTable(tbody, rows, emptyEl, onCycleStatus, getMeta) {
  clearElement(tbody);

  if (!rows || rows.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
    }
    return;
  }

  if (emptyEl) {
    emptyEl.hidden = true;
  }

  for (const record of rows) {
    const tr = document.createElement('tr');
    const meta = getMeta ? getMeta(record) : null;

    tr.appendChild(createEl('td', '', record.id));
    tr.appendChild(createEl('td', '', record.title));
    tr.appendChild(createEl('td', '', record.category));

    const statusTd = document.createElement('td');
    const statusClass = STATUS_BADGE_CLASSES[record.status] || 'badge';
    statusTd.appendChild(createEl('span', statusClass, record.status));
    tr.appendChild(statusTd);

    tr.appendChild(createEl('td', '', record.assignedUser));
    tr.appendChild(createEl('td', '', record.priority));
    tr.appendChild(createEl('td', '', record.date));
    tr.appendChild(createEl('td', '', record.value.toLocaleString()));

    const actionTd = document.createElement('td');
    const btn = createEl('button', 'btn btn-secondary btn-small', 'Cycle Status');
    btn.type = 'button';
    if (meta) {
      btn.title = `WeakMap access count: ${meta.accessCount}`;
    }
    btn.addEventListener('click', () => onCycleStatus(record.id, record.status));
    actionTd.appendChild(btn);
    tr.appendChild(actionTd);

    tbody.appendChild(tr);
  }
}

export function renderPagination(container, pagination, onPageChange) {
  clearElement(container);

  const infoText =
    pagination.totalItems === 0
      ? 'Showing 0 records'
      : `Showing ${pagination.startIndex + 1} to ${pagination.endIndex} of ${pagination.totalItems} records`;

  container.appendChild(createEl('span', 'meta-text', infoText));

  const controls = createEl('div', 'pagination-buttons');

  const prevBtn = createEl('button', 'btn btn-page btn-small', 'Prev');
  prevBtn.type = 'button';
  prevBtn.disabled = pagination.page <= 1;
  prevBtn.addEventListener('click', () => onPageChange(pagination.page - 1));

  const pageLabel = createEl('span', 'meta-text', `Page ${pagination.page} of ${pagination.totalPages}`);

  const nextBtn = createEl('button', 'btn btn-page btn-small', 'Next');
  nextBtn.type = 'button';
  nextBtn.disabled = pagination.page >= pagination.totalPages;
  nextBtn.addEventListener('click', () => onPageChange(pagination.page + 1));

  controls.appendChild(prevBtn);
  controls.appendChild(pageLabel);
  controls.appendChild(nextBtn);
  container.appendChild(controls);
}

export function renderBatchOutput(container, batchInfo) {
  clearElement(container);

  if (!batchInfo) {
    container.appendChild(createEl('p', 'meta-text', 'Click "Next 10 Records" to pull the first batch.'));
    return;
  }

  if (batchInfo.done) {
    container.appendChild(createEl('p', 'meta-text', batchInfo.message || 'All batches consumed. Click Restart to run again.'));
    return;
  }

  container.appendChild(
    createEl(
      'p',
      'meta-text',
      `Batch ${batchInfo.batchNumber}: records ${batchInfo.startIndex + 1} to ${batchInfo.endIndex + 1}`
    )
  );

  const list = createEl('ul', 'batch-list');
  for (const item of batchInfo.items) {
    list.appendChild(createEl('li', '', `${item.id}: ${item.title} (${item.status})`));
  }
  container.appendChild(list);
}

export function renderBenchmarkOutput(container, result) {
  clearElement(container);

  if (!result) {
    container.appendChild(createEl('p', 'meta-text', 'Click "Run Benchmark" to compare Array.find() vs Map.get().'));
    return;
  }

  if (result.empty) {
    container.appendChild(createEl('p', 'meta-text', result.message));
    return;
  }

  container.appendChild(
    createEl(
      'p',
      '',
      `${result.iterations} lookups across ${result.recordCount} records:`
    )
  );

  const list = createEl('ul', 'batch-list');
  list.appendChild(createEl('li', '', `Map build cost (one-time): ${result.mapBuildMs} ms`));
  list.appendChild(createEl('li', '', `Array.find(): ${result.arrayTimeMs} ms (${result.arrayHits} hits)`));
  list.appendChild(createEl('li', '', `Map.get(): ${result.mapTimeMs} ms (${result.mapHits} hits)`));
  if (result.speedup !== null) {
    list.appendChild(createEl('li', '', `Relative ratio: Map was ~${result.speedup}x faster in this run`));
  }
  container.appendChild(list);

  container.appendChild(createEl('p', 'meta-text', 'Limitations:'));
  const noteList = createEl('ul', 'batch-list');
  for (const line of result.limitations) {
    noteList.appendChild(createEl('li', 'meta-text', line));
  }
  container.appendChild(noteList);
}

export function renderRuntimeNotes(container, symbolDemo, iteratorDemo, weakMapDemo) {
  clearElement(container);

  const symCard = createEl('div', 'note-card');
  symCard.appendChild(createEl('h3', '', 'Symbol Internal Key'));
  if (symbolDemo) {
    symCard.appendChild(createEl('p', '', `Record: ${symbolDemo.recordId}`));
    symCard.appendChild(createEl('p', '', `Value: ${symbolDemo.symbolValue}`));
    symCard.appendChild(createEl('p', '', `Hidden from Object.keys(): ${symbolDemo.symbolKeyPresent ? 'Yes' : 'No'}`));
  } else {
    symCard.appendChild(createEl('p', 'meta-text', 'No records loaded.'));
  }

  const iterCard = createEl('div', 'note-card');
  iterCard.appendChild(createEl('h3', '', 'Custom Iterable (Symbol.iterator)'));
  iterCard.appendChild(createEl('p', '', `Collection size: ${iteratorDemo.totalSize}`));
  iterCard.appendChild(
    createEl(
      'p',
      '',
      iteratorDemo.preview.length > 0 ? `First via for...of: ${iteratorDemo.preview.join(', ')}` : 'Empty collection.'
    )
  );

  const wmCard = createEl('div', 'note-card');
  wmCard.appendChild(createEl('h3', '', 'WeakMap Metadata'));
  if (weakMapDemo && weakMapDemo.meta) {
    wmCard.appendChild(createEl('p', '', `Record: ${weakMapDemo.recordId}`));
    wmCard.appendChild(createEl('p', '', `Access count: ${weakMapDemo.meta.accessCount}`));
    wmCard.appendChild(createEl('p', '', `Last source: ${weakMapDemo.meta.lastSource}`));
  } else {
    wmCard.appendChild(createEl('p', 'meta-text', 'No records loaded.'));
  }

  container.appendChild(symCard);
  container.appendChild(iterCard);
  container.appendChild(wmCard);
}
