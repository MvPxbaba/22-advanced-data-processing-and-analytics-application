// Symbol, Map, Set, WeakMap, custom iterator and batch generator

export const INTERNAL_META_KEY = Symbol('internalRecordId');

// WeakMap lets GC drop metadata automatically when a record object is gone
const recordMetaStore = new WeakMap();

// keeps internal id hidden from normal object keys
export function tagRecordWithSymbol(record, index) {
  if (!record || typeof record !== 'object') {
    return record;
  }

  return {
    ...record,
    [INTERNAL_META_KEY]: `sym-${index + 1}-${record.id}`
  };
}

export function setRecordMeta(record, meta) {
  if (!record || typeof record !== 'object') {
    return;
  }
  recordMetaStore.set(record, { ...meta });
}

export function getRecordMeta(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  return recordMetaStore.get(record) || null;
}

export function touchRecordMeta(record, source = 'lookup') {
  if (!record || typeof record !== 'object') {
    return null;
  }

  const current = recordMetaStore.get(record) || {
    loadedAt: new Date().toISOString(),
    accessCount: 0,
    lastSource: source
  };

  const updated = {
    ...current,
    accessCount: current.accessCount + 1,
    lastSource: source
  };

  recordMetaStore.set(record, updated);
  return updated;
}

// fast O(1) lookup table keyed by normalized task id (first record wins on duplicate ids)
export function createRecordIndex(records) {
  const map = new Map();
  let duplicateIds = 0;

  if (!Array.isArray(records)) {
    return { map, duplicateIds };
  }

  for (const record of records) {
    if (record && typeof record.id === 'string' && record.id.trim() !== '') {
      const normalizedId = record.id.trim().toUpperCase();
      if (map.has(normalizedId)) {
        duplicateIds += 1;
        continue;
      }
      map.set(normalizedId, record);
    }
  }

  return { map, duplicateIds };
}

export function createRecordMap(records) {
  return createRecordIndex(records).map;
}

// build grouped buckets once so filtering avoids scanning everything
export function groupRecordsBy(records, field) {
  const grouped = new Map();
  if (!Array.isArray(records) || typeof field !== 'string') {
    return grouped;
  }

  for (const record of records) {
    if (!record || typeof record !== 'object') {
      continue;
    }

    const key = record[field] ?? 'Unknown';
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key).push(record);
  }

  return grouped;
}

export function getUniqueValues(records, field) {
  const unique = new Set();
  if (!Array.isArray(records) || typeof field !== 'string') {
    return unique;
  }

  for (const record of records) {
    if (record && record[field] !== undefined && record[field] !== null) {
      const value = String(record[field]).trim();
      if (value !== '') {
        unique.add(value);
      }
    }
  }

  return unique;
}

// keep the first record we see for each value
export function removeDuplicatesBy(records, field) {
  if (!Array.isArray(records)) {
    return { uniqueRecords: [], removedCount: 0 };
  }

  const seen = new Set();
  const uniqueRecords = [];

  for (const record of records) {
    if (!record || typeof record !== 'object') {
      continue;
    }

    const rawKey = record[field];
    const key =
      typeof rawKey === 'string'
        ? rawKey.trim().toLowerCase()
        : rawKey ?? '__missing__';

    if (!seen.has(key)) {
      seen.add(key);
      uniqueRecords.push(record);
    }
  }

  return {
    uniqueRecords,
    removedCount: records.length - uniqueRecords.length
  };
}

// lets us loop over records with for...of
export function createRecordCollection(records) {
  const snapshot = Array.isArray(records) ? records.slice() : [];

  return {
    get size() {
      return snapshot.length;
    },
    [Symbol.iterator]() {
      let index = 0;

      return {
        next() {
          if (index < snapshot.length) {
            const value = snapshot[index];
            index += 1;
            return { value, done: false };
          }
          return { value: undefined, done: true };
        }
      };
    }
  };
}

// returns 10 records per .next() call instead of loading all at once
export function* batchRecords(records, batchSize = 10) {
  if (!Array.isArray(records) || records.length === 0) {
    return;
  }

  const safeSize = Number.isInteger(batchSize) && batchSize > 0 ? batchSize : 10;
  let batchNumber = 1;

  for (let i = 0; i < records.length; i += safeSize) {
    const items = records.slice(i, i + safeSize);
    yield {
      batchNumber,
      startIndex: i,
      endIndex: i + items.length - 1,
      items
    };
    batchNumber += 1;
  }
}
