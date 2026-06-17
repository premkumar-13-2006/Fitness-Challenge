const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 4173;
const rootDir = __dirname;
const dbPath = path.join(rootDir, "database.json");

const defaultState = {
  members: [
    { name: "Arya", points: 1240, streak: 21 },
    { name: "You", points: 1118, streak: 18 },
    { name: "Maya", points: 1060, streak: 16 },
  ],
  workouts: [
    {
      name: "Arya",
      workout: "HIIT circuit",
      points: 90,
      streak: 21,
      createdAt: new Date().toISOString(),
    },
    {
      name: "Maya",
      workout: "Morning run",
      points: 65,
      streak: 16,
      createdAt: new Date().toISOString(),
    },
  ],
};

let clients = [];

const ensureDatabase = () => {
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify(defaultState, null, 2));
  }
};

const readState = () => {
  ensureDatabase();
  return JSON.parse(fs.readFileSync(dbPath, "utf8"));
};

const writeState = (state) => {
  fs.writeFileSync(dbPath, JSON.stringify(state, null, 2));
};

const sendJson = (res, statusCode, data) => {
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
};

const collectBody = (req) =>
  new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });

const broadcast = (state) => {
  const payload = `event: state\ndata: ${JSON.stringify(state)}\n\n`;
  clients.forEach((client) => client.write(payload));
};

const addWorkout = async (req, res) => {
  try {
    const body = JSON.parse(await collectBody(req));
    const name = String(body.name || "").trim().slice(0, 40);
    const workout = String(body.workout || "").trim().slice(0, 80);
    const points = Number(body.points);
    const streak = Number(body.streak);

    if (!name || !workout || !Number.isFinite(points) || points < 1 || points > 500) {
      sendJson(res, 400, { error: "Please enter a valid name, workout, and points." });
      return;
    }

    const state = readState();
    const existingMember = state.members.find((member) => member.name.toLowerCase() === name.toLowerCase());
    const safeStreak = Number.isFinite(streak) && streak >= 0 ? Math.round(streak) : 0;
    const workoutEntry = {
      name,
      workout,
      points: Math.round(points),
      streak: safeStreak,
      createdAt: new Date().toISOString(),
    };

    if (existingMember) {
      existingMember.points += workoutEntry.points;
      existingMember.streak = Math.max(existingMember.streak, safeStreak);
      existingMember.name = name;
    } else {
      state.members.push({ name, points: workoutEntry.points, streak: safeStreak });
    }

    state.members.sort((a, b) => b.points - a.points);
    state.workouts.unshift(workoutEntry);
    state.workouts = state.workouts.slice(0, 12);

    writeState(state);
    sendJson(res, 201, workoutEntry);
    broadcast(state);
  } catch (error) {
    sendJson(res, 400, { error: "Invalid request." });
  }
};

const serveStatic = (req, res) => {
  const requestedPath = req.url === "/" ? "/index.html" : decodeURIComponent(req.url.split("?")[0]);
  const filePath = path.join(rootDir, requestedPath);

  if (!filePath.startsWith(rootDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath);
    const types = {
      ".html": "text/html",
      ".css": "text/css",
      ".js": "application/javascript",
      ".json": "application/json",
    };

    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
    res.end(data);
  });
};

const server = http.createServer(async (req, res) => {
  if (req.url === "/api/state" && req.method === "GET") {
    sendJson(res, 200, readState());
    return;
  }

  if (req.url === "/api/workouts" && req.method === "POST") {
    await addWorkout(req, res);
    return;
  }

  if (req.url === "/api/events" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(`event: state\ndata: ${JSON.stringify(readState())}\n\n`);
    clients.push(res);
    req.on("close", () => {
      clients = clients.filter((client) => client !== res);
    });
    return;
  }

  serveStatic(req, res);
});

ensureDatabase();
server.listen(PORT, () => {
  console.log(`Fitness Challenge Community running at http://localhost:${PORT}`);
});