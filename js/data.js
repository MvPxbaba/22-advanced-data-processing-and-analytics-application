// builds 120 sample tasks for the dashboard

const CATEGORIES = [
  'Frontend',
  'Backend',
  'Database',
  'Testing',
  'DevOps',
  'Documentation'
];

const STATUSES = ['Completed', 'In Progress', 'Pending', 'Blocked'];

const USERS = [
  'Ali Hassan',
  'Sara Khan',
  'Usman Tariq',
  'Ayesha Malik',
  'Bilal Ahmed',
  'Hina Raza',
  'Zainab Noor',
  'Omar Farooq'
];

const PRIORITIES = ['High', 'Medium', 'Low'];

const BASE_TITLES = [
  'Build login form validation',
  'Fix dashboard chart alignment',
  'Add pagination helper',
  'Optimize user query index',
  'Create API error handler',
  'Write unit tests for filters',
  'Update environment config',
  'Review pull request checklist',
  'Refactor table sorting logic',
  'Clean unused stylesheet rules',
  'Document module exports',
  'Verify backup restore script'
];

function padNumber(num, length) {
  return String(num).padStart(length, '0');
}

// spread dates across the year instead of putting all tasks on one day
function buildDateString(index) {
  const start = new Date('2026-01-05T00:00:00Z');
  const dayOffset = (index * 3) % 300;
  start.setUTCDate(start.getUTCDate() + dayOffset);
  return start.toISOString().slice(0, 10);
}

// repeat the first 12 titles so we can test remove duplicates by title
function buildTitle(index) {
  const base = BASE_TITLES[index % BASE_TITLES.length];
  if (index >= 108) {
    return `${base} #1`;
  }
  const cycle = Math.floor(index / BASE_TITLES.length) + 1;
  return `${base} #${cycle}`;
}

export function createSampleRecords(count = 120) {
  const records = [];

  for (let i = 0; i < count; i++) {
    const idNumber = padNumber(i + 1, 3);
    const value = 100 + ((i * 73) % 950);

// modulo spreads categories/statuses/users evenly so filters stay balanced
    records.push({
      id: `TSK-${idNumber}`,
      title: buildTitle(i),
      category: CATEGORIES[i % CATEGORIES.length],
      status: STATUSES[(i * 3 + Math.floor(i / 6)) % STATUSES.length],
      assignedUser: USERS[(i * 5) % USERS.length],
      priority: PRIORITIES[(i * 2) % PRIORITIES.length],
      date: buildDateString(i),
      value
    });
  }

  return records;
}

export const SAMPLE_RECORDS = createSampleRecords(120);
