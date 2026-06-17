/**
 * AffordMed Campus Notifications - Stage 6: Priority Inbox
 * 
 * Determines the top 'n' most important unread notifications.
 * Priority rules:
 * 1. Weight: Placement > Result > Event
 * 2. Recency: Newer timestamp first
 * 
 * Uses an efficient Min-Heap of size 'n' to process incoming streams in O(M log n) time.
 */

const fs = require('fs');
const path = require('path');

// Manually load .env if present
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    content.split(/\r?\n/).forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const parts = trimmed.split('=');
      if (parts.length >= 2) {
        const key = parts[0].trim();
        const val = parts.slice(1).join('=').trim();
        process.env[key] = val;
      }
    });
  }
} catch (e) {}

const API_URL = process.env.NOTIFICATION_API_URL || 'http://4.224.186.213/evaluation-service/notifications';
const AUTH_TOKEN = process.env.AUTH_TOKEN || ''; // Read from env
const N = parseInt(process.env.NOTIFICATIONS_COUNT || '10', 10);

class MinHeapPriorityQueue {
  constructor(capacity) {
    this.capacity = capacity;
    this.heap = [];
  }

  /**
   * Get weight of a notification type
   * Placement > Result > Event
   */
  getWeight(type) {
    const t = (type || '').toLowerCase();
    switch (t) {
      case 'placement': return 3;
      case 'result': return 2;
      case 'event': return 1;
      default: return 0;
    }
  }

  /**
   * Compares two notifications.
   * Returns:
   *   < 0 if a has lower priority than b
   *   > 0 if a has higher priority than b
   *   0 if they have equal priority
   */
  compare(a, b) {
    const wA = this.getWeight(a.Type);
    const wB = this.getWeight(b.Type);
    if (wA !== wB) {
      return wA - wB; // Higher weight = higher priority
    }
    // Tie-breaker: Timestamp (newer first)
    const timeA = new Date(a.Timestamp).getTime();
    const timeB = new Date(b.Timestamp).getTime();
    return timeA - timeB; // Higher time = newer = higher priority
  }

  /**
   * Insert a notification into the heap
   */
  add(notification) {
    if (this.heap.length < this.capacity) {
      this.heap.push(notification);
      this.upHeap(this.heap.length - 1);
    } else {
      // If new item is higher priority than the lowest in our top N, replace it
      if (this.compare(notification, this.heap[0]) > 0) {
        this.heap[0] = notification;
        this.downHeap(0);
      }
    }
  }

  upHeap(index) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.compare(this.heap[index], this.heap[parent]) < 0) {
        this.swap(index, parent);
        index = parent;
      } else {
        break;
      }
    }
  }

  downHeap(index) {
    const length = this.heap.length;
    while (2 * index + 1 < length) {
      let left = 2 * index + 1;
      let right = left + 1;
      let smallest = left;
      if (right < length && this.compare(this.heap[right], this.heap[left]) < 0) {
        smallest = right;
      }
      if (this.compare(this.heap[smallest], this.heap[index]) < 0) {
        this.swap(index, smallest);
        index = smallest;
      } else {
        break;
      }
    }
  }

  swap(i, j) {
    const temp = this.heap[i];
    this.heap[i] = this.heap[j];
    this.heap[j] = temp;
  }

  /**
   * Returns the top notifications sorted descending (highest priority first)
   */
  getSorted() {
    return [...this.heap].sort((a, b) => this.compare(b, a));
  }
}

// Mock notifications in case of network/auth issues
const MOCK_NOTIFICATIONS = [
  { ID: "n1", Type: "Event", Message: "Coding Contest Registration", Timestamp: "2026-06-17 08:00:00" },
  { ID: "n2", Type: "Result", Message: "Semester-1 End Exams Published", Timestamp: "2026-06-17 09:30:00" },
  { ID: "n3", Type: "Placement", Message: "Google Referral Drive Open", Timestamp: "2026-06-17 10:00:00" },
  { ID: "n4", Type: "Event", Message: "Guest Lecture on ML", Timestamp: "2026-06-16 14:00:00" },
  { ID: "n5", Type: "Result", Message: "Revaluation Results for Math-III", Timestamp: "2026-06-17 11:15:00" },
  { ID: "n6", Type: "Placement", Message: "Microsoft Placement Interview List", Timestamp: "2026-06-17 11:00:00" },
  { ID: "n7", Type: "Event", Message: "Sports Meet Registration", Timestamp: "2026-06-17 07:00:00" },
  { ID: "n8", Type: "Result", Message: "Practical Lab Exam Marks Out", Timestamp: "2026-06-15 16:30:00" },
  { ID: "n9", Type: "Placement", Message: "Infosys Drive Scheduled", Timestamp: "2026-06-16 09:00:00" },
  { ID: "n10", Type: "Placement", Message: "Adobe Off-Campus Drive", Timestamp: "2026-06-17 11:20:00" },
  { ID: "n11", Type: "Result", Message: "Mid-Term Grade Sheets Available", Timestamp: "2026-06-17 11:18:00" },
  { ID: "n12", Type: "Event", Message: "Annual Cultural Fest registration", Timestamp: "2026-06-17 11:21:00" }
];

async function fetchNotifications() {
  if (!AUTH_TOKEN) {
    console.log("⚠️ No AUTH_TOKEN provided in env. Falling back to local mock dataset.");
    return MOCK_NOTIFICATIONS;
  }

  try {
    const headers = { 'Authorization': `Bearer ${AUTH_TOKEN}` };
    console.log(`📡 Fetching notifications from ${API_URL}...`);
    
    const response = await fetch(API_URL, { headers });
    if (!response.ok) {
      throw new Error(`HTTP Error Status: ${response.status}`);
    }
    const data = await response.json();
    return data.notifications || [];
  } catch (error) {
    console.error(`❌ API Error: ${error.message}. Falling back to local mock dataset.`);
    return MOCK_NOTIFICATIONS;
  }
}

async function main() {
  console.log("=========================================");
  console.log("      CAMPUS NOTIFICATION SYSTEM         ");
  console.log("       STAGE 6: PRIORITY INBOX           ");
  console.log("=========================================\n");

  const rawNotifications = await fetchNotifications();
  
  if (!rawNotifications || rawNotifications.length === 0) {
    console.log("⚠️ No notifications found.");
    return;
  }

  console.log(`📝 Total unread notifications received: ${rawNotifications.length}`);
  console.log(`⚙️ Filtering top ${N} notifications based on Weight (Placement > Result > Event) and Recency...\n`);

  const priorityInbox = new MinHeapPriorityQueue(N);
  
  // Feed the stream of notifications into the heap
  for (const notif of rawNotifications) {
    priorityInbox.add(notif);
  }

  // Retrieve sorted results
  const topNotifications = priorityInbox.getSorted();

  console.log(`🌟 --- TOP ${topNotifications.length} PRIORITY NOTIFICATIONS --- 🌟`);
  console.table(
    topNotifications.map((n, idx) => ({
      Rank: idx + 1,
      ID: n.ID,
      Type: n.Type,
      Message: n.Message,
      Timestamp: n.Timestamp
    }))
  );
  console.log("=========================================\n");
}

main();
