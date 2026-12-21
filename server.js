// server.js — osDrakes.io deitou sem sono: jogo + multiplayer online no mesmo endereço
// Uso: npm init -y && npm install ws   depois   node server.js
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript",
  ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".svg": "image/svg+xml", ".ico": "image/x-icon" };

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  if (urlPath !== "/index.html" && !urlPath.startsWith("/assets/")) {
    res.writeHead(404); return res.end("404");
  }
  const file = path.join(__dirname, urlPath);
  if (!file.startsWith(__dirname)) { res.writeHead(403); return res.end("403"); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("404"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });
const rooms = new Map();

function makeCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = "";
    for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms.has(code));
  return code;
}
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }

wss.on("connection", (ws) => {
  ws.room = null;
  ws.role = null;
  ws.on("message", (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === "ping") { send(ws, { t: "pong", t0: m.t0 }); return; }
    if (m.t === "create") {
      if (m.role !== "thief" && m.role !== "police") return send(ws, { t: "error", code: "bad-role" });
      const code = makeCode();
      rooms.set(code, { host: ws, guest: null, hostRole: m.role });
      ws.room = code; ws.role = m.role;
      send(ws, { t: "created", code: code, role: m.role });
      return;
    }
    if (m.t === "join") {
      const code = String(m.code || "").toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) return send(ws, { t: "error", code: "room-not-found" });
      if (room.guest) return send(ws, { t: "error", code: "room-full" });
      room.guest = ws;
      ws.room = code;
      ws.role = room.hostRole === "thief" ? "police" : "thief";
      send(ws, { t: "joined", code: code, role: ws.role });
      send(room.host, { t: "peer-joined", role: ws.role });
      return;
    }
    if (m.t === "relay" && ws.room) {
      const room = rooms.get(ws.room);
      if (!room) return;
      const other = room.host === ws ? room.guest : room.host;
      if (other) send(other, { t: "relay", data: m.data });
    }
  });
  ws.on("close", () => {
    if (!ws.room) return;
    const room = rooms.get(ws.room);
    rooms.delete(ws.room);
    if (room) {
      const other = room.host === ws ? room.guest : room.host;
      if (other) send(other, { t: "peer-left" });
    }
  });
});

server.listen(PORT, () => {
  console.log("osDrakes.io deitou sem sono online em http://localhost:" + PORT);
});
