// data store logic, kept separate from DOM stuff

import {
  INTERNAL_META_KEY,
  tagRecordWithSymbol,
  setRecordMeta,
  getRecordMeta,
  touchRecordMeta,
  createRecordIndex,
  groupRecordsBy,
  getUniqueValues,
  removeDuplicatesBy,
  createRecordCollection,
  batchRecords
} from './structures.js';

import {
  getTotalRecords,
  getTotalValue,
  getAverageValue,
  getCompletionRate,
  getCategorySummary,
  getStatusDistribution,
  compose,
  filterByField,
  sortByField,
  createMemoized,
  updateRecordStatusImmutable
} from './functional.js';

const STATUS_CYCLE = ['Pending', 'In Progress', 'Completed', 'Blocked'];
const FILTER_FIELDS = ['category', 'status', 'assignedUser', 'priority'];

function cleanText(value, fallback) {
  if (typeof value === 'string' && value.trim() !== '') {
    return value.trim();
  }
  return fallback;
}

function cleanDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  return '1970-01-01';
}

// clean bad or missing fields so broken input never crashes the dashboard
export function sanitizeRecord(raw, index = 0) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const parsedValue = Number(raw.value);
  const safeValue = Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : 0;

  const baseRecord = {
    id: cleanText(raw.id, `INVALID-${index + 1}`),
    title: cleanText(raw.title, 'Untitled Task'),
    category: cleanText(raw.category, 'Uncategorized'),
    status: cleanText(raw.status, 'Pending'),
    assignedUser: cleanText(raw.assignedUser, 'Unassigned'),
    priority: cleanText(raw.priority, 'Low'),
    date: cleanDate(raw.date),
    value: safeValue
  };

  return tagRecordWithSymbol(baseRecord, index);
}

function buildFilterSignature(filters) {
  return [
    filters.search || '',
    filters.category || 'ALL',
    filters.status || 'ALL',
    filters.assignedUser || 'ALL',
    filters.priority || 'ALL'
  ].join('|');
}

function computeSummary(records) {
  return {
    totalRecords: getTotalRecords(records),
    totalValue: getTotalValue(records),
    averageValue: getAverageValue(records),
    completionRate: getCompletionRate(records),
    categoryStats: getCategorySummary(records),
    statusDistribution: getStatusDistribution(records)
  };
}

export function getNextStatus(currentStatus) {
  const index = STATUS_CYCLE.indexOf(currentStatus);
  if (index === -1) {
    return STATUS_CYCLE[0];
  }
  return STATUS_CYCLE[(index + 1) % STATUS_CYCLE.length];
}

export function createDataStore(initialRecords = []) {
  // snapshot initial input so Reset Data can restore it cleanly
  const originalSource = Array.isArray(initialRecords)
    ? initialRecords.map((item) => (item && typeof item === 'object' ? { ...item } : item))
    : [];

  let records = [];
  let version = 0;
  let invalidSkipped = 0;
  let duplicateIdCount = 0;
  let recordMap = new Map();
  let groups = {};
  let uniques = {};
  let collection = createRecordCollection([]);

  const memoizedSummary = createMemoized(
    (_cacheKey, dataset) => computeSummary(dataset),
    (cacheKey) => cacheKey
  );

  function rebuildIndexes(nextRecords) {
    records = nextRecords;
    version += 1;

    // clear cached summaries after any data change
    memoizedSummary.clear();

    const indexed = createRecordIndex(records);
    recordMap = indexed.map;
    duplicateIdCount = indexed.duplicateIds;
    groups = {};
    uniques = {};

    // keep filter options in Sets and records in Maps for quick lookups
    for (const field of FILTER_FIELDS) {
      groups[field] = groupRecordsBy(records, field);
      uniques[field] = getUniqueValues(records, field);
    }

    const loadedAt = new Date().toISOString();
    for (const record of records) {
      // keep existing metadata for untouched records across immutable updates
      if (!getRecordMeta(record)) {
        setRecordMeta(record, {
          loadedAt,
          accessCount: 0,
          lastSource: 'load'
        });
      }
    }

    collection = createRecordCollection(records);
  }

  function load(rawList) {
    invalidSkipped = 0;
    const cleaned = [];

    if (Array.isArray(rawList)) {
      rawList.forEach((raw, idx) => {
        const sanitized = sanitizeRecord(raw, idx);
        if (sanitized) {
          cleaned.push(sanitized);
        } else {
          invalidSkipped += 1;
        }
      });
    }

    rebuildIndexes(cleaned);
    return { loaded: cleaned.length, skipped: invalidSkipped };
  }

  // use exact ID map lookup or the smallest grouped bucket when possible
  function pickCandidateRecords(filters) {
    const rawSearch = (filters.search || '').trim();
    if (rawSearch !== '') {
      const exactKey = rawSearch.toUpperCase();
      if (recordMap.has(exactKey)) {
        const matched = recordMap.get(exactKey);
        touchRecordMeta(matched, 'map-lookup');
        return {
          candidates: [matched],
          strategy: 'Map exact ID lookup'
        };
      }
    }

    let smallestBucket = null;
    let chosenField = null;

    for (const field of FILTER_FIELDS) {
      const selected = filters[field];
      if (!selected || selected === 'ALL') {
        continue;
      }

      const bucket = groups[field].get(selected) || [];
      if (smallestBucket === null || bucket.length < smallestBucket.length) {
        smallestBucket = bucket;
        chosenField = field;
      }
    }

    if (smallestBucket !== null) {
      return {
        candidates: smallestBucket,
        strategy: `Map group bucket (${chosenField})`
      };
    }

    return {
      candidates: records,
      strategy: 'Full dataset scan'
    };
  }

  function filterRecords(filters = {}) {
    const { candidates, strategy } = pickCandidateRecords(filters);

    const filterPipeline = compose(
      filterByField('priority')(filters.priority),
      filterByField('assignedUser')(filters.assignedUser),
      filterByField('status')(filters.status),
      filterByField('category')(filters.category)
    );

    let filtered = filterPipeline(candidates);
    const searchTerm = (filters.search || '').trim().toLowerCase();

    if (searchTerm !== '') {
      filtered = filtered.filter((record) => {
        return (
          record.id.toLowerCase().includes(searchTerm) ||
          record.title.toLowerCase().includes(searchTerm) ||
          record.assignedUser.toLowerCase().includes(searchTerm) ||
          record.category.toLowerCase().includes(searchTerm)
        );
      });
    }

    return { filtered, strategy };
  }

  function query(options = {}) {
    const {
      search = '',
      category = 'ALL',
      status = 'ALL',
      assignedUser = 'ALL',
      priority = 'ALL',
      sortBy = 'id',
      sortDir = 'asc',
      page = 1,
      pageSize = 10
    } = options;

    const filters = { search, category, status, assignedUser, priority };
    const { filtered, strategy } = filterRecords(filters);

    const signature = `v${version}|${buildFilterSignature(filters)}`;
    const memoResult = memoizedSummary(signature, filtered);

    const sorted = sortByField(filtered, sortBy, sortDir);

    const safePageSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 10;
    const totalPages = Math.max(1, Math.ceil(sorted.length / safePageSize));
    const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
    const startIndex = (safePage - 1) * safePageSize;
    const rows = sorted.slice(startIndex, startIndex + safePageSize);

    return {
      rows,
      summary: memoResult.value,
      cacheInfo: {
        fromCache: memoResult.fromCache,
        version,
        ...memoizedSummary.getStats()
      },
      strategy,
      pagination: {
        page: safePage,
        pageSize: safePageSize,
        totalItems: sorted.length,
        totalPages,
        startIndex,
        endIndex: startIndex + rows.length
      }
    };
  }

  function deduplicateBy(field) {
    if (!['title', 'category', 'status', 'assignedUser', 'priority'].includes(field)) {
      return { removedCount: 0, remainingCount: records.length };
    }

    const { uniqueRecords, removedCount } = removeDuplicatesBy(records, field);
    if (removedCount > 0) {
      rebuildIndexes(uniqueRecords);
    }

    return {
      removedCount,
      remainingCount: records.length
    };
  }

  function updateStatus(id, newStatus) {
    if (typeof id !== 'string' || id.trim() === '') {
      return { updated: false, previousStatus: null };
    }

    const normalizedId = id.trim().toUpperCase();
    const existing = recordMap.get(normalizedId);
    if (!existing) {
      return { updated: false, previousStatus: null };
    }

    const previousMeta = getRecordMeta(existing);
    const nextRecords = updateRecordStatusImmutable(records, existing.id, newStatus);
    const stillUnchanged = records === nextRecords;

    if (!stillUnchanged) {
      const prevStatus = existing.status;
      rebuildIndexes(nextRecords);
      const updatedRecord = recordMap.get(normalizedId);
      // carry metadata onto the new immutable object reference so history stays intact
      if (previousMeta) {
        setRecordMeta(updatedRecord, previousMeta);
      }
      touchRecordMeta(updatedRecord, 'status-update');
      return { updated: true, previousStatus: prevStatus, newStatus };
    }

    return { updated: false, previousStatus: existing.status };
  }

  function reset() {
    return load(originalSource);
  }

  function clearAll() {
    return load([]);
  }

  function getFilterOptions() {
    return {
      category: uniques.category,
      status: uniques.status,
      assignedUser: uniques.assignedUser,
      priority: uniques.priority
    };
  }

  function getBatchGenerator(batchSize = 10) {
    return batchRecords(records, batchSize);
  }

  function getSymbolDemo() {
    const first = records[0];
    if (!first) {
      return null;
    }

    return {
      recordId: first.id,
      symbolValue: first[INTERNAL_META_KEY],
      visibleKeys: Object.keys(first),
      symbolKeyPresent: Object.getOwnPropertySymbols(first).includes(INTERNAL_META_KEY)
    };
  }

  function getIteratorPreview(limit = 5) {
    const preview = [];
    for (const record of collection) {
      preview.push(record.id);
      if (preview.length >= limit) {
        break;
      }
    }
    return {
      totalSize: collection.size,
      preview
    };
  }

  function getWeakMapDemo() {
    const first = records[0];
    if (!first) {
      return null;
    }
    return {
      recordId: first.id,
      meta: getRecordMeta(first)
    };
  }

  function runLookupBenchmark(iterations = 1000, useLargeDataset = false) {
    if (!useLargeDataset && records.length === 0) {
      return {
        empty: true,
        message: 'Load records first to run the benchmark.'
      };
    }

    const targetRecords = useLargeDataset
      ? Array.from({ length: 10000 }, (_, i) => ({
          id: `SYN-${String(i + 1).padStart(5, '0')}`,
          value: i
        }))
      : records;

    const safeIterations = Number.isInteger(iterations) && iterations > 0 ? iterations : 1000;
    const probeIds = [];
    for (let i = 0; i < safeIterations; i++) {
      // grab IDs from the second half plus a few missing ones so Array.find works harder
      if (i % 10 === 0) {
        probeIds.push(`MISSING-${i}`);
      } else {
        const half = Math.floor(targetRecords.length / 2);
        const index = half + (i % Math.max(1, targetRecords.length - half));
        const safeIndex = Math.min(index, targetRecords.length - 1);
        probeIds.push(targetRecords[safeIndex].id);
      }
    }

    // measure one-time Map construction cost too for a fair comparison
    const buildStart = performance.now();
    const benchMap = new Map();
    for (const rec of targetRecords) {
      benchMap.set(rec.id, rec);
    }
    const mapBuildMs = performance.now() - buildStart;

    // short warmup so JIT optimization does not skew the first loop
    for (let i = 0; i < Math.min(50, probeIds.length); i++) {
      targetRecords.find((rec) => rec.id === probeIds[i]);
      benchMap.get(probeIds[i]);
    }

    const arrayStart = performance.now();
    let arrayHits = 0;
    for (const id of probeIds) {
      if (targetRecords.find((rec) => rec.id === id)) {
        arrayHits += 1;
      }
    }
    const arrayTimeMs = performance.now() - arrayStart;

    const mapStart = performance.now();
    let mapHits = 0;
    for (const id of probeIds) {
      if (benchMap.get(id)) {
        mapHits += 1;
      }
    }
    const mapTimeMs = performance.now() - mapStart;

    const speedup = mapTimeMs > 0 ? arrayTimeMs / mapTimeMs : null;

    return {
      empty: false,
      recordCount: targetRecords.length,
      iterations: safeIterations,
      mapBuildMs: Number(mapBuildMs.toFixed(3)),
      arrayTimeMs: Number(arrayTimeMs.toFixed(3)),
      mapTimeMs: Number(mapTimeMs.toFixed(3)),
      arrayHits,
      mapHits,
      speedup: speedup ? Number(speedup.toFixed(2)) : null,
      limitations: [
        'Small datasets finish very quickly, so micro-timings can fluctuate (try the 10,000-record mode).',
        'Browser timer precision and background CPU activity affect measurements.',
        'Map gains O(1) lookups after paying the one-time build cost and extra memory.'
      ]
    };
  }

  load(initialRecords);

  return {
    load,
    reset,
    clearAll,
    query,
    deduplicateBy,
    updateStatus,
    getFilterOptions,
    getBatchGenerator,
    getSymbolDemo,
    getIteratorPreview,
    getWeakMapDemo,
    getMeta: getRecordMeta,
    getTotalCount: () => records.length,
    getInvalidSkipped: () => invalidSkipped,
    getDuplicateIdCount: () => duplicateIdCount,
    getVersion: () => version,
    runLookupBenchmark
  };
}
