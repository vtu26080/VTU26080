# Campus Notification System Design

This document details the system design, API contracts, database query optimizations, and scaling architectures for the Campus Notification System, spanning Stages 1, 3, 4, 5, and 6.

---

## Stage 1: API Design & Real-Time Architecture

The Campus Notification System provides students with real-time updates regarding **Placements**, **Events**, and **Results**.

### 1. Core Endpoints

All endpoints require authentication and should include the following header:
- `Authorization: Bearer <JWT_TOKEN>`
- `Content-Type: application/json`

#### A. Fetch Notifications
Retrieve a list of notifications for the logged-in student.
- **Method**: `GET`
- **Path**: `/api/v1/notifications`
- **Query Parameters**:
  - `page` (optional, default: `1`): Page number for pagination.
  - `limit` (optional, default: `20`): Number of items per page.
  - `status` (optional): Filter by status (`read` or `unread`).
  - `type` (optional): Filter by category (`Placement`, `Result`, `Event`).
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "page": 1,
    "limit": 10,
    "total": 45,
    "notifications": [
      {
        "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
        "type": "Result",
        "message": "Mid-semester examination results published.",
        "status": "unread",
        "timestamp": "2026-04-22 17:51:30"
      },
      {
        "id": "c138085a-0d86-4a34-9e69-3900a14576bd",
        "type": "Placement",
        "message": "Google recruitment drive begins tomorrow.",
        "status": "read",
        "timestamp": "2026-06-17T04:20:00Z"
      }
    ]
  }
  ```

#### B. Mark Notification as Read
Mark a specific notification as read.
- **Method**: `PATCH`
- **Path**: `/api/v1/notifications/:id/read`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "Notification marked as read",
    "notificationId": "d146095a-0d86-4a34-9e69-3900a14576bc"
  }
  ```

#### C. Mark All as Read
Mark all unread notifications as read.
- **Method**: `POST`
- **Path**: `/api/v1/notifications/read-all`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "All notifications marked as read",
    "updatedCount": 8
  }
  ```

#### D. Delete Notification
Delete a notification from history.
- **Method**: `DELETE`
- **Path**: `/api/v1/notifications/:id`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "Notification deleted successfully"
  }
  ```

---

### 2. Real-time Notification Design

To deliver notifications instantly to logged-in students without constant polling, we recommend **Server-Sent Events (SSE)**.

#### Architecture Choice: Server-Sent Events (SSE) vs WebSockets
1. **Server-Sent Events (SSE)**: Best suited because notification delivery is a **unidirectional** flow (Server $\rightarrow$ Client). SSE runs over standard HTTP, supports automatic reconnection out of the box, and bypasses firewall issues common to WebSockets.
2. **WebSockets**: Ideal if students needed to send real-time actions back to the server over the same connection, but unnecessary for plain receipt.

#### SSE API Contract
- **Endpoint**: `/api/v1/notifications/stream`
- **Method**: `GET`
- **Headers**:
  - `Accept: text/event-stream`
  - `Cache-Control: no-cache`
  - `Connection: keep-alive`
- **Connection Handshake**:
  The client establishes a persistent HTTP connection. When a new notification occurs (e.g., placement post), the server broadcasts a chunk of data.
- **Payload Format**:
  ```http
  event: notification
  data: {"id":"e55938fa-1c9c-4867-bf1b-d1123a1766a2", "type":"Placement", "message":"New placement listing for Amazon", "timestamp":"2026-06-17T05:50:00Z"}
  ```

---

## Stage 3: Database Query Optimization & Indexing

As the database grows to 50,000 students and 5,000,000 notifications, queries that were once fast begin to execute slowly due to full-table scans.

### 1. Analysis of the Query
```sql
SELECT * FROM notifications 
WHERE studentID = 1042 AND isRead = false 
ORDER BY createdAt DESC;
```

#### A. Accuracy
The query is **logically accurate** for fetching all unread notifications for student `1042` sorted by creation date in descending order. However, selecting all columns (`SELECT *`) is a bad practice in production, as it fetches unnecessary metadata/columns, wasting network bandwidth and DB memory.

#### B. Reason for Slowness
- **Full-Table Scan**: In the absence of proper indexes, the database must scan all **5,000,000 rows** to filter out notifications belonging to `studentID = 1042` and `isRead = false`.
- **Filesort**: After filtering, the database has to sort the retrieved rows by `createdAt DESC` in memory, which is computationally expensive ($O(K \log K)$ sorting cost where $K$ is matched rows).

---

### 2. Proposed Changes & Computational Cost

#### A. The Solution: Composite Index
We should create a **composite index** covering all three columns utilized in the filter and sort clauses:
```sql
CREATE INDEX idx_student_unread_created 
ON notifications (studentID, isRead, createdAt DESC);
```

#### B. Impact on Performance
- **From $O(N)$ to $O(\log N + K)$**: Instead of a full-table scan, the query optimizer performs a B-Tree index seek. It goes directly to the portion of the index matching `studentID = 1042` and `isRead = false`.
- **No Sort Overhead**: Since the index stores the keys sorted by `createdAt DESC`, the database reads the rows in the exact order requested, eliminating the "filesort" operation entirely.

---

### 3. Evaluating Single-Column Indexes on Every Column
Another developer suggested adding individual indexes on every column "to be safe."

> [!WARNING]
> **This advice is highly ineffective and should not be followed.**
> - **Write Performance Degrades**: Every `INSERT`, `UPDATE`, and `DELETE` operation has to update all indexes. This increases write latency exponentially.
> - **High Storage Overhead**: Individual indexes take massive disk space and RAM, sometimes exceeding the database size itself.
> - **Inability to Optimize Compound Filters**: Most query optimizers can only use **one index per table** for a query. Having single indexes on `studentID` and `isRead` does not allow the DB to filter on both columns and sort on `createdAt` simultaneously as effectively as a single composite index does.

---

### 4. Fetch Placement Notifications in Last 7 Days
Query to find all students who got a placement notification in the last 7 days:
```sql
SELECT DISTINCT studentID 
FROM notifications 
WHERE notificationType = 'Placement' 
  AND createdAt >= NOW() - INTERVAL 7 DAY;
```
*(Assumes `notificationType` holds the enum value `'Placement'` and `createdAt` is a SQL timestamp).*

---

## Stage 4: Database Performance Tuning & Scalability Strategies

Fetching notifications on each page load for every student overwhelms the database. Below are four strategies to improve performance, along with their trade-offs:

### 1. Strategy A: In-Memory Caching (Redis/Memcached)
Store each student's unread notification count and top 10 notifications in a cache.
- **Trade-offs**:
  - **Pros**: Extremely low latency (sub-millisecond reads). Relieves the primary database from read pressure.
  - **Cons**: Cache invalidation complexity. We must write logic to update or invalidate the cache every time a new notification is created, marked as read, or deleted.

### 2. Strategy B: Push-Based Architecture (SSE / WebSockets)
Establish a persistent SSE or WebSocket channel. The server pushes notifications to active users when they occur.
- **Trade-offs**:
  - **Pros**: Completely eliminates "page load" polling query spikes. Immediate user notification.
  - **Cons**: High persistent connection management on the backend (requires servers configured for high socket counts, e.g., Node.js / Go).

### 3. Strategy C: Read Replicas
Direct read operations (fetching lists of notifications) to read-replicas, while write operations (creating/marking as read) are sent to the primary database.
- **Trade-offs**:
  - **Pros**: Easily scales read capacity horizontally.
  - **Cons**: Replication lag. A student might mark a notification as read, but on a quick page refresh, they might still see it as unread because the replica is a few milliseconds behind the primary.

---

## Stage 5: Mass Notification Architecture & Failure Handling

### 1. Shortcomings of the Synchronous Loop
The proposed pseudocode:
```javascript
for student_id in student_ids:
  send_email(student_id)
  save_to_db(student_id)
  push_to_app(student_id)
```
#### Shortcomings identified:
1. **Synchronous Blocking**: For 50,000 students, calling APIs and doing DB inserts sequentially in a loop will take hours (e.g. 50,000 * 100ms = 1.38 hours). The web request thread will block.
2. **HTTP Timeouts (504 / 500)**: Since this runs inside an HTTP request handler, the connection will time out (usually after 30-60 seconds), resulting in 504 Gateway Timeouts or 500 status codes.
3. **No Fault Tolerance**: If the loop fails at user 20,000 due to a network glitch, the process halts, leaving 30,000 users without notifications. There is no simple way to resume without duplicate deliveries.
4. **API Rate Limits**: Rapidly calling the Email API 50,000 times in a tight loop will trigger rate limits and crash the process.

---

### 2. Improved Architecture

To handle mass notifications reliably, we must decouple the request from the execution using an **Asynchronous Message Queue / Task Processor** (e.g., BullMQ with Redis, RabbitMQ, or Celery).

```mermaid
graph TD
    A[HR Client] -->|Notify All Request| B(API Gateway/Controller)
    B -->|Publish Broadcast Job| C[Message Queue / Redis]
    B -->|Immediate 202 Accepted| A
    C -->|Worker Pulls Job| D{Broadcast Worker}
    D -->|1. Bulk DB Insert| E[(Database)]
    D -->|2. Chunk Student IDs| F[Email & Push Queues]
    F -->|Individual Jobs| G[Email Worker]
    F -->|Individual Jobs| H[Push Worker]
    G -->|Send Email| I[Email Service API]
    H -->|Send Realtime SSE| J[SSE / Client App]
```

### 3. Production-Grade Pseudocode Implementation

#### A. Web Controller (API Endpoint)
Immediately returns a response to the client, preventing timeouts.
```javascript
// POST /api/v1/admin/notify-all
async function notifyAllController(req, res) {
  const { message } = req.body;
  if (!message) {
    return res.status(400).json({ success: false, error: "Message is required" });
  }

  try {
    // Fetch all student IDs in a lightweight query
    const studentIds = await db.getAllStudentIds(); // Returns array of IDs

    // Enqueue a single broadcast job
    const job = await notificationQueue.add('broadcast-job', {
      studentIds,
      message
    }, {
      attempts: 3,
      backoff: 10000 // Retry broadcast setup after 10s if queue broker fails
    });

    // Return 220 Accepted immediately
    return res.status(202).json({
      success: true,
      message: "Notification broadcast initiated successfully.",
      jobId: job.id,
      recipientCount: studentIds.length
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}
```

#### B. Broadcast Queue Worker
Processes the job in the background, chunking operations and batching database writes.
```javascript
// Background Worker processing the broadcast-job
notificationQueue.process('broadcast-job', async (job) => {
  const { studentIds, message } = job.data;
  const CHUNK_SIZE = 1000;
  const total = studentIds.length;

  console.log(`🚀 Starting notification broadcast to ${total} students.`);

  for (let i = 0; i < total; i += CHUNK_SIZE) {
    const chunk = studentIds.slice(i, i + CHUNK_SIZE);

    try {
      // 1. Bulk DB Insert (1 query instead of 1,000 queries)
      // Query format: INSERT INTO notifications (student_id, message) VALUES (1, 'msg'), (2, 'msg')...
      await db.bulkInsertNotifications(chunk, message);

      // 2. Queue individual email/push tasks
      // This distributes network load across multiple parallel specialized workers
      const tasks = chunk.map(studentId => {
        return emailQueue.add('send-email', { studentId, message }, {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 } // Exponential backoff for rate limit handling
        });
      });
      await Promise.all(tasks);

      // Update progress in database/redis
      const progressPercent = Math.min(Math.round(((i + chunk.length) / total) * 100), 100);
      await job.progress(progressPercent);
      console.log(`✅ Broadcast progress: ${progressPercent}%`);
    } catch (chunkError) {
      console.error(`❌ Failed to process broadcast chunk starting at index ${i}:`, chunkError);
      // Log failed indices for manual review or secondary retry worker
      await db.logFailedBroadcastChunk(chunk, message, chunkError.message);
    }
  }
  
  console.log("🏁 Broadcast task fully dispatched.");
});
```

---

## Stage 6: Priority Inbox Implementation & Optimization

### 1. Priority Metric & Scoring Logic
The Priority Inbox displays the top $N$ most important unread notifications first. Priority is resolved using two factors:
1. **Type Weight**: Placement is more critical than Result, which is more critical than Event.
   - $\text{Weight}(\text{Placement}) = 3$
   - $\text{Weight}(\text{Result}) = 2$
   - $\text{Weight}(\text{Event}) = 1$
   - Other types default to $0$.
2. **Recency**: Standard lexicographical or epoch comparison of the ISO/SQL `Timestamp`.

#### Sorting Criteria
For any two notifications $A$ and $B$:
- If $\text{Weight}(A) > \text{Weight}(B)$, then $A$ has higher priority.
- If $\text{Weight}(A) < \text{Weight}(B)$, then $B$ has higher priority.
- If $\text{Weight}(A) = \text{Weight}(B)$, then the one with the more recent `Timestamp` has higher priority.

---

### 2. Algorithmic Efficiency for Streaming Data
As new notifications arrive continuously, sorting the entire list of size $K$ repeatedly takes $O(K \log K)$ time. To maintain the top $N$ notifications efficiently, we employ a **Min-Heap (Priority Queue)** of maximum size $N$.

#### Heap Algorithm Workflow:
1. Maintain a Min-Heap of capacity $N$.
2. For each incoming notification:
   - If the heap has fewer than $N$ items, push the notification.
   - If the heap has $N$ items, compare the incoming notification with the root of the heap (which holds the *lowest priority item* among the current top $N$).
   - If the new notification has a **higher** priority than the root:
     - Pop the root (discarding it from the top $N$).
     - Push the new notification into the heap.
   - If it has a lower or equal priority, ignore it.
3. **Time Complexity**: Inserting/replacing elements in the heap takes $O(\log N)$ time. For $M$ incoming notifications, the overall time is $O(M \log N)$, which is optimal since $N \ll M$.
