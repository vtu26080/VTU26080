
const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '.env') });

const DEPOTS_API_URL = process.env.DEPOTS_API_URL || 'http://4.224.186.213/evaluation-service/depots';
const VEHICLES_API_URL = process.env.VEHICLES_API_URL || 'http://4.224.186.213/evaluation-service/vehicles';
const AUTH_TOKEN = process.env.AUTH_TOKEN || ''; // Read from env

// Realistic mock depots based on prompt images
const MOCK_DEPOTS = [
  { ID: 1, MechanicHours: 60 },
  { ID: 2, MechanicHours: 135 },
  { ID: 3, MechanicHours: 188 },
  { ID: 4, MechanicHours: 97 },
  { ID: 5, MechanicHours: 164 }
];

// Realistic mock vehicles/tasks based on prompt images
const MOCK_VEHICLES = [
  { TaskID: "t01", Duration: 1, Impact: 5, DepotID: 1 },
  { TaskID: "73ce9dca-1536-4a7a-9f1e-c67083afad61", Duration: 6, Impact: 2, DepotID: 1 },
  { TaskID: "4b6e22ee-b4ed-45a4-a6af-5294b0d69f37", Duration: 1, Impact: 3, DepotID: 1 },
  { TaskID: "d6372f32-852b-46a9-8e8c-e730fecc3c22", Duration: 5, Impact: 5, DepotID: 1 },
  { TaskID: "ec40b581-bdfc-43e0-a047-871fdafe8167", Duration: 7, Impact: 3, DepotID: 1 },
  { TaskID: "fb1e3165-67c9-4e96-a5c3-2d20085d293b", Duration: 6, Impact: 3, DepotID: 1 },
  { TaskID: "330065c0-3815-4e10-a18a-b93b117e30a8", Duration: 5, Impact: 1, DepotID: 1 },
  { TaskID: "72a91abc-4ed7-492c-9e99-348e7437953b", Duration: 5, Impact: 9, DepotID: 1 },
  { TaskID: "8a7ff5b1-335c-4a2f-96d8-09c4a362e781", Duration: 6, Impact: 10, DepotID: 1 },
  
  // Tasks for Depot 2 (larger budget: 135 hours)
  { TaskID: "t21", Duration: 20, Impact: 50, DepotID: 2 },
  { TaskID: "t22", Duration: 30, Impact: 65, DepotID: 2 },
  { TaskID: "t23", Duration: 15, Impact: 40, DepotID: 2 },
  { TaskID: "t24", Duration: 25, Impact: 60, DepotID: 2 },
  { TaskID: "t25", Duration: 35, Impact: 75, DepotID: 2 },
  { TaskID: "t26", Duration: 40, Impact: 80, DepotID: 2 },
  { TaskID: "t27", Duration: 10, Impact: 30, DepotID: 2 },
  
  // Tasks for Depot 3 (larger budget: 188 hours)
  { TaskID: "t31", Duration: 50, Impact: 120, DepotID: 3 },
  { TaskID: "t32", Duration: 60, Impact: 140, DepotID: 3 },
  { TaskID: "t33", Duration: 40, Impact: 95, DepotID: 3 },
  { TaskID: "t34", Duration: 30, Impact: 70, DepotID: 3 },
  { TaskID: "t35", Duration: 20, Impact: 50, DepotID: 3 },
  { TaskID: "t36", Duration: 10, Impact: 25, DepotID: 3 },
  
  // Tasks for Depot 4 (97 hours)
  { TaskID: "t41", Duration: 25, Impact: 55, DepotID: 4 },
  { TaskID: "t42", Duration: 35, Impact: 80, DepotID: 4 },
  { TaskID: "t43", Duration: 15, Impact: 30, DepotID: 4 },
  { TaskID: "t44", Duration: 30, Impact: 70, DepotID: 4 },
  { TaskID: "t45", Duration: 20, Impact: 45, DepotID: 4 },
  
  // Tasks for Depot 5 (164 hours)
  { TaskID: "t51", Duration: 40, Impact: 90, DepotID: 5 },
  { TaskID: "t52", Duration: 45, Impact: 110, DepotID: 5 },
  { TaskID: "t53", Duration: 30, Impact: 70, DepotID: 5 },
  { TaskID: "t54", Duration: 50, Impact: 125, DepotID: 5 },
  { TaskID: "t55", Duration: 25, Impact: 60, DepotID: 5 },
  { TaskID: "t56", Duration: 15, Impact: 35, DepotID: 5 }
];

async function fetchData(url) {
  if (!AUTH_TOKEN) {
    throw new Error("No AUTH_TOKEN configured");
  }
  const headers = { 'Authorization': `Bearer ${AUTH_TOKEN}` };
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`HTTP Error Status: ${response.status}`);
  }
  return await response.json();
}

/**
 * Solve 0/1 Knapsack Optimization using Dynamic Programming
 */
function solveKnapsack(tasks, capacity) {
  const n = tasks.length;
  if (n === 0 || capacity <= 0) {
    return { maxImpact: 0, selectedTasks: [], totalDuration: 0 };
  }

  // Create DP table: rows = items, cols = capacity
  const dp = Array(n + 1).fill(0).map(() => Array(capacity + 1).fill(0));

  // Build the DP table
  for (let i = 1; i <= n; i++) {
    const task = tasks[i - 1];
    const duration = task.Duration;
    const impact = task.Impact;

    for (let w = 0; w <= capacity; w++) {
      if (duration <= w) {
        dp[i][w] = Math.max(
          dp[i - 1][w], 
          dp[i - 1][w - duration] + impact
        );
      } else {
        dp[i][w] = dp[i - 1][w];
      }
    }
  }

  // Backtrack to retrieve selected tasks
  let w = capacity;
  const selectedTasks = [];
  for (let i = n; i > 0; i--) {
    if (dp[i][w] !== dp[i - 1][w]) {
      const task = tasks[i - 1];
      selectedTasks.push(task);
      w -= task.Duration;
    }
  }

  return {
    maxImpact: dp[n][capacity],
    selectedTasks: selectedTasks.reverse(),
    totalDuration: capacity - w
  };
}

async function main() {
  console.log("=================================================");
  console.log("      VEHICLE MAINTENANCE SCHEDULER             ");
  console.log("          0/1 KNAPSACK OPTIMIZER                ");
  console.log("=================================================\n");

  let depots = [];
  let vehicles = [];
  let usingMock = false;

  try {
    console.log("📡 Fetching data from AffordMed APIs...");
    const depotsData = await fetchData(DEPOTS_API_URL);
    const vehiclesData = await fetchData(VEHICLES_API_URL);

    depots = depotsData.depots || [];
    vehicles = vehiclesData.vehicles || [];
    console.log("✅ Successfully fetched data from live APIs.");
  } catch (error) {
    console.log(`⚠️ Fetch failed (${error.message}). Falling back to local mock dataset.\n`);
    depots = MOCK_DEPOTS;
    vehicles = MOCK_VEHICLES;
    usingMock = true;
  }

  console.log(`📊 Loaded ${depots.length} depots and ${vehicles.length} maintenance tasks.`);

  // Group vehicles/tasks by DepotID.
  // If no DepotID is present in API response, we group them dynamically or assume global pool.
  const tasksByDepot = {};
  depots.forEach(depot => {
    tasksByDepot[depot.ID] = [];
  });

  const unassignedTasks = [];
  vehicles.forEach(vehicle => {
    // Normalize properties (ensure correct casing of Duration/Impact/DepotID)
    const normalizedTask = {
      TaskID: vehicle.TaskID || vehicle.id || vehicle.ID || vehicle.taskId,
      Duration: parseInt(vehicle.Duration || vehicle.duration || vehicle.MechanicHours || '0', 10),
      Impact: parseInt(vehicle.Impact || vehicle.impact || vehicle.score || '0', 10),
      DepotID: vehicle.DepotID || vehicle.depotId || vehicle.depot_id
    };

    if (normalizedTask.DepotID && tasksByDepot[normalizedTask.DepotID]) {
      tasksByDepot[normalizedTask.DepotID].push(normalizedTask);
    } else {
      unassignedTasks.push(normalizedTask);
    }
  });

  // If tasks are unassigned (or if the API returns a global list without DepotID),
  // distribute them to all depots to optimize individually.
  if (unassignedTasks.length > 0) {
    depots.forEach(depot => {
      // If a depot had no assigned tasks, give it the global unassigned pool
      if (tasksByDepot[depot.ID].length === 0) {
        tasksByDepot[depot.ID] = [...unassignedTasks];
      }
    });
  }

  // Solve Knapsack optimization for each Depot
  depots.forEach(depot => {
    const depotTasks = tasksByDepot[depot.ID] || [];
    const capacity = depot.MechanicHours;

    console.log(`\n🏢 Depot #${depot.ID} | Available Budget: ${capacity} Hours | Pending Tasks: ${depotTasks.length}`);
    
    if (depotTasks.length === 0) {
      console.log("   No tasks assigned to this depot.");
      return;
    }

    const result = solveKnapsack(depotTasks, capacity);

    console.log(`   🏆 Maximum Impact Score Achieved: ${result.maxImpact}`);
    console.log(`   ⏳ Mechanic Hours Scheduled: ${result.totalDuration} / ${capacity} hours`);
    console.log(`   📋 Optimal Task List (${result.selectedTasks.length} tasks):`);

    console.table(
      result.selectedTasks.map(t => ({
        'Task ID': t.TaskID,
        'Duration (Hours)': t.Duration,
        'Impact Score': t.Impact
      }))
    );
  });

  console.log("\n=================================================");
  console.log("       OPTIMIZATION PROCESS COMPLETED            ");
  console.log("=================================================\n");
}

main();
