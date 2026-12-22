// pure helpers, compose, memoize and immutable updates

const PRIORITY_RANK = {
  High: 3,
  Medium: 2,
  Low: 1
};

// pure summary helpers: same input always gives same output, no mutations
export function getTotalRecords(records) {
  if (!Array.isArray(records)) {
    return 0;
  }
  return records.length;
}

export function getTotalValue(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return 0;
  }

  return records.reduce((sum, record) => {
    const numeric = Number(record?.value);
    return sum + (Number.isFinite(numeric) ? numeric : 0);
  }, 0);
}

export function getAverageValue(records) {
  const total = getTotalRecords(records);
  if (total === 0) {
    return 0;
  }
  return Number((getTotalValue(records) / total).toFixed(2));
}

export function getCompletionRate(records) {
  const total = getTotalRecords(records);
  if (total === 0) {
    return 0;
  }

  const completed = records.reduce((count, record) => {
    return count + (record?.status === 'Completed' ? 1 : 0);
  }, 0);

  return Number(((completed / total) * 100).toFixed(1));
}

export function getCategorySummary(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return [];
  }

  const buckets = new Map();

  for (const record of records) {
    const category = record?.category || 'Uncategorized';
    const numeric = Number(record?.value);
    const safeValue = Number.isFinite(numeric) ? numeric : 0;

    if (!buckets.has(category)) {
      buckets.set(category, {
        category,
        count: 0,
        totalValue: 0,
        completedCount: 0
      });
    }

    const entry = buckets.get(category);
    entry.count += 1;
    entry.totalValue += safeValue;
    if (record?.status === 'Completed') {
      entry.completedCount += 1;
    }
  }

  return Array.from(buckets.values())
    .map((entry) => ({
      ...entry,
      averageValue: Number((entry.totalValue / entry.count).toFixed(2))
    }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

export function getStatusDistribution(records) {
  const total = getTotalRecords(records);
  if (total === 0) {
    return [];
  }

  const counts = new Map();

  for (const record of records) {
    const status = record?.status || 'Unknown';
    counts.set(status, (counts.get(status) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([status, count]) => ({
      status,
      count,
      percent: Number(((count / total) * 100).toFixed(1))
    }))
    .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status));
}

export function compose(...fns) {
  return (initialValue) => fns.reduceRight((acc, fn) => fn(acc), initialValue);
}

// curried so we can chain filters inside compose()
export function filterByField(field) {
  return (expectedValue) => (records) => {
    if (!Array.isArray(records)) {
      return [];
    }
    if (!expectedValue || expectedValue === 'ALL') {
      return records;
    }
    return records.filter((record) => record?.[field] === expectedValue);
  };
}

export function sortByField(records, field = 'id', direction = 'asc') {
  if (!Array.isArray(records)) {
    return [];
  }

  const multiplier = direction === 'desc' ? -1 : 1;

  // slice first so sort() does not reorder the caller's array
  return records.slice().sort((a, b) => {
    if (field === 'value') {
      const rawA = Number(a?.value);
      const rawB = Number(b?.value);
      const numA = Number.isFinite(rawA) ? rawA : 0;
      const numB = Number.isFinite(rawB) ? rawB : 0;
      return (numA - numB) * multiplier;
    }
    if (field === 'priority') {
      const rankA = PRIORITY_RANK[a?.priority] || 0;
      const rankB = PRIORITY_RANK[b?.priority] || 0;
      return (rankA - rankB) * multiplier;
    }
    const valA = String(a?.[field] ?? '');
    const valB = String(b?.[field] ?? '');
    return valA.localeCompare(valB) * multiplier;
  });
}

// simple cache wrapper that also counts hits and misses
export function createMemoized(fn, keyFn) {
  const cache = new Map();
  let hits = 0;
  let misses = 0;

  function memoized(...args) {
    const key = keyFn ? keyFn(...args) : JSON.stringify(args);
    if (cache.has(key)) {
      hits += 1;
      return {
        value: cache.get(key),
        fromCache: true
      };
    }

    misses += 1;
    const result = fn(...args);
    cache.set(key, result);
    return {
      value: result,
      fromCache: false
    };
  }

  memoized.clear = () => {
    cache.clear();
  };

  memoized.getStats = () => ({
    hits,
    misses,
    size: cache.size
  });

  return memoized;
}

// copy only the changed record so the original array stays untouched
export function updateRecordStatusImmutable(records, id, newStatus) {
  if (!Array.isArray(records) || !id || !newStatus) {
    return records;
  }

  return records.map((record) => {
    if (record.id !== id) {
      return record;
    }
    return {
      ...record,
      status: newStatus
    };
  });
}

export function patchRecordImmutable(record, updates) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  return {
    ...record,
    ...(updates && typeof updates === 'object' ? updates : {})
  };
}

export function appendRecordImmutable(records, newRecord) {
  const base = Array.isArray(records) ? records : [];
  if (!newRecord || typeof newRecord !== 'object') {
    return base.slice();
  }
  return [...base, { ...newRecord }];
}
