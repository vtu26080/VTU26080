# Campus Notification System Design

This document details the system design, API contracts, and architectural choices for the Campus Notification System, divided into Stage 1 (Foundational API & Real-time Design) and Stage 6 (Priority Inbox Implementation).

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
