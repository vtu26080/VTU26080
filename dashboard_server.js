/**
 * AffordMed Campus Hiring Evaluation - Interactive Dashboard Server
 * 
 * A zero-dependency, native Node.js HTTP server that hosts the local 
 * dashboard and interactive assessment simulators on http://localhost:3000.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = 3000;

// Load env values
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const parts = trimmed.split('=');
      if (parts.length >= 2) {
        process.env[parts[0].trim()] = parts.slice(1).join('=').trim();
      }
    });
  }
} catch (e) {}

// Min-Heap logic for notifications
class MinHeap {
  constructor(capacity) {
    this.capacity = capacity;
    this.heap = [];
  }
  getWeight(type) {
    const t = (type || '').toLowerCase();
    if (t === 'placement') return 3;
    if (t === 'result') return 2;
    if (t === 'event') return 1;
    return 0;
  }
  compare(a, b) {
    const wA = this.getWeight(a.Type);
    const wB = this.getWeight(b.Type);
    if (wA !== wB) return wA - wB;
    return new Date(a.Timestamp).getTime() - new Date(b.Timestamp).getTime();
  }
  add(item) {
    if (this.heap.length < this.capacity) {
      this.heap.push(item);
      this.upHeap(this.heap.length - 1);
    } else if (this.compare(item, this.heap[0]) > 0) {
      this.heap[0] = item;
      this.downHeap(0);
    }
  }
  upHeap(i) {
    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      if (this.compare(this.heap[i], this.heap[p]) < 0) {
        this.swap(i, p);
        i = p;
      } else break;
    }
  }
  downHeap(i) {
    const len = this.heap.length;
    while (2 * i + 1 < len) {
      let l = 2 * i + 1;
      let r = l + 1;
      let s = l;
      if (r < len && this.compare(this.heap[r], this.heap[l]) < 0) s = r;
      if (this.compare(this.heap[s], this.heap[i]) < 0) {
        this.swap(i, s);
        i = s;
      } else break;
    }
  }
  swap(i, j) {
    const t = this.heap[i];
    this.heap[i] = this.heap[j];
    this.heap[j] = t;
  }
  getSorted() {
    return [...this.heap].sort((a, b) => this.compare(b, a));
  }
}

// 0/1 Knapsack optimization algorithm
function solveKnapsack(tasks, capacity) {
  const n = tasks.length;
  if (n === 0 || capacity <= 0) {
    return { maxImpact: 0, selectedTasks: [], totalDuration: 0 };
  }
  const dp = Array(n + 1).fill(0).map(() => Array(capacity + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    const task = tasks[i - 1];
    const dur = task.Duration;
    const imp = task.Impact;
    for (let w = 0; w <= capacity; w++) {
      if (dur <= w) {
        dp[i][w] = Math.max(dp[i - 1][w], dp[i - 1][w - dur] + imp);
      } else {
        dp[i][w] = dp[i - 1][w];
      }
    }
  }
  let w = capacity;
  const selected = [];
  for (let i = n; i > 0; i--) {
    if (dp[i][w] !== dp[i - 1][w]) {
      selected.push(tasks[i - 1]);
      w -= tasks[i - 1].Duration;
    }
  }
  return {
    maxImpact: dp[n][capacity],
    selectedTasks: selected.reverse(),
    totalDuration: capacity - w
  };
}

// Mock database storage for interactive frontend
const notificationsDb = [
  { ID: "n1", Type: "Event", Message: "Coding Contest Registration", Timestamp: "2026-06-17 08:00:00" },
  { ID: "n2", Type: "Result", Message: "Semester-1 End Exams Published", Timestamp: "2026-06-17 09:30:00" },
  { ID: "n3", Type: "Placement", Message: "Google Referral Drive Open", Timestamp: "2026-06-17 10:00:00" },
  { ID: "n4", Type: "Event", Message: "Guest Lecture on ML", Timestamp: "2026-06-16 14:00:00" },
  { ID: "n5", Type: "Result", Message: "Revaluation Results for Math-III", Timestamp: "2026-06-17 11:15:00" },
  { ID: "n6", Type: "Placement", Message: "Microsoft Placement Interview List", Timestamp: "2026-06-17 11:00:00" },
  { ID: "n7", Type: "Event", Message: "Sports Meet Registration", Timestamp: "2026-06-17 07:00:00" },
  { ID: "n8", Type: "Result", Message: "Practical Lab Exam Marks Out", Timestamp: "2026-06-15 16:30:00" },
  { ID: "n9", Type: "Placement", Message: "Infosys Drive Scheduled", Timestamp: "2026-06-16 09:00:00" },
  { ID: "n10", Type: "Placement", Message: "Adobe Off-Campus Drive", Timestamp: "2026-06-17 11:20:00" }
];

const schedulerDb = {
  depots: [
    { ID: 1, MechanicHours: 60 },
    { ID: 2, MechanicHours: 135 },
    { ID: 3, MechanicHours: 188 }
  ],
  vehicles: [
    { TaskID: "t01", Duration: 1, Impact: 5, DepotID: 1 },
    { TaskID: "73ce9dca-1536-4a7a-9f1e-c67083afad61", Duration: 6, Impact: 2, DepotID: 1 },
    { TaskID: "4b6e22ee-b4ed-45a4-a6af-5294b0d69f37", Duration: 1, Impact: 3, DepotID: 1 },
    { TaskID: "d6372f32-852b-46a9-8e8c-e730fecc3c22", Duration: 5, Impact: 5, DepotID: 1 },
    { TaskID: "ec40b581-bdfc-43e0-a047-871fdafe8167", Duration: 7, Impact: 3, DepotID: 1 },
    { TaskID: "fb1e3165-67c9-4e96-a5c3-2d20085d293b", Duration: 6, Impact: 3, DepotID: 1 },
    { TaskID: "330065c0-3815-4e10-a18a-b93b117e30a8", Duration: 5, Impact: 1, DepotID: 1 },
    { TaskID: "72a91abc-4ed7-492c-9e99-348e7437953b", Duration: 5, Impact: 9, DepotID: 1 },
    { TaskID: "8a7ff5b1-335c-4a2f-96d8-09c4a362e781", Duration: 6, Impact: 10, DepotID: 1 }
  ]
};

// Request parser utility
function getRequestData(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        resolve({});
      }
    });
  });
}

// HTTP Server Router
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // Set default headers
  const setJsonHeaders = () => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  };

  // OPTIONS handler for CORS preflight
  if (req.method === 'OPTIONS') {
    setJsonHeaders();
    res.writeHead(204);
    res.end();
    return;
  }

  // --- API Routes ---

  // GET design document content
  if (pathname === '/api/docs/design' && req.method === 'GET') {
    setJsonHeaders();
    try {
      const filepath = path.join(__dirname, 'notification_system_design.md');
      const content = fs.readFileSync(filepath, 'utf8');
      res.writeHead(200);
      res.end(JSON.stringify({ success: true, content }));
    } catch (e) {
      res.writeHead(500);
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // GET walkthrough content
  if (pathname === '/api/docs/walkthrough' && req.method === 'GET') {
    setJsonHeaders();
    try {
      const filepath = path.join(__dirname, 'walkthrough.md');
      const content = fs.readFileSync(filepath, 'utf8');
      res.writeHead(200);
      res.end(JSON.stringify({ success: true, content }));
    } catch (e) {
      res.writeHead(500);
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // GET current notifications list & computed priority top 10
  if (pathname === '/api/notifications' && req.method === 'GET') {
    setJsonHeaders();
    const capacity = parseInt(parsedUrl.query.limit || '10', 10);
    const heap = new MinHeap(capacity);
    notificationsDb.forEach(n => heap.add(n));
    res.writeHead(200);
    res.end(JSON.stringify({
      success: true,
      all: notificationsDb,
      priority: heap.getSorted()
    }));
    return;
  }

  // POST add a notification and return updated ranking
  if (pathname === '/api/notifications' && req.method === 'POST') {
    setJsonHeaders();
    const data = await getRequestData(req);
    if (!data.Message || !data.Type) {
      res.writeHead(400);
      res.end(JSON.stringify({ success: false, error: "Type and Message are required" }));
      return;
    }
    const newNotif = {
      ID: 'n_' + Date.now(),
      Type: data.Type,
      Message: data.Message,
      Timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };
    notificationsDb.unshift(newNotif);

    const capacity = parseInt(parsedUrl.query.limit || '10', 10);
    const heap = new MinHeap(capacity);
    notificationsDb.forEach(n => heap.add(n));

    res.writeHead(201);
    res.end(JSON.stringify({
      success: true,
      added: newNotif,
      all: notificationsDb,
      priority: heap.getSorted()
    }));
    return;
  }

  // GET depots & vehicles data
  if (pathname === '/api/schedule' && req.method === 'GET') {
    setJsonHeaders();
    res.writeHead(200);
    res.end(JSON.stringify({
      success: true,
      depots: schedulerDb.depots,
      vehicles: schedulerDb.vehicles
    }));
    return;
  }

  // POST solve Knapsack schedule for customized tasks
  if (pathname === '/api/schedule/solve' && req.method === 'POST') {
    setJsonHeaders();
    const data = await getRequestData(req);
    const capacity = parseInt(data.capacity || '60', 10);
    const tasks = data.tasks || [];
    
    const result = solveKnapsack(tasks, capacity);
    res.writeHead(200);
    res.end(JSON.stringify({
      success: true,
      result
    }));
    return;
  }

  // --- Static File Serving ---

  // Default to index.html
  let filePath = pathname === '/' ? '/index.html' : pathname;
  let extname = path.extname(filePath);
  let contentType = 'text/html';

  switch (extname) {
    case '.js':
      contentType = 'text/javascript';
      break;
    case '.css':
      contentType = 'text/css';
      break;
    case '.json':
      contentType = 'application/json';
      break;
    case '.png':
      contentType = 'image/png';
      break;
    case '.jpg':
      contentType = 'image/jpg';
      break;
  }

  const fullPath = path.join(__dirname, 'public', filePath);
  try {
    if (fs.existsSync(fullPath) && !fs.statSync(fullPath).isDirectory()) {
      const content = fs.readFileSync(fullPath);
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    } else {
      // Fallback to serving the HTML index for SPA behavior or if file missing
      const indexHtml = path.join(__dirname, 'public', 'index.html');
      if (fs.existsSync(indexHtml)) {
        const content = fs.readFileSync(indexHtml);
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(content, 'utf-8');
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('404 Not Found');
      }
    }
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end(`Server Error: ${error.message}`);
  }
});

server.listen(PORT, () => {
  console.log(`\n🚀 AffordMed Interactive Dashboard running at:`);
  console.log(`   👉 http://localhost:${PORT}\n`);
});
