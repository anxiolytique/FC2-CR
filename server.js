#!/usr/bin/env node
/**
 * Cloud Radar Server for Omega/FC2 CS2
 *
 * Multi-user support with randomized paths. Each session gets a unique URL:
 *   https://DOMAIN.TLD/radar/{random_string}
 *
 * Sessions are deleted after 90 seconds of no connection (no data POST from client).
 */

const http = require("http");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const SESSION_TIMEOUT_MS = 90 * 1000; // 90 seconds
const CLEANUP_INTERVAL_MS = 30 * 1000; // Run cleanup every 30 seconds
const PATH_LENGTH = 24; // Length of random path segment (alphanumeric)

const sessions = new Map(); // path -> { data, lastActivity }

function generateRandomPath() {
    return crypto.randomBytes(Math.ceil(PATH_LENGTH / 2))
        .toString("hex")
        .slice(0, PATH_LENGTH);
}

function cleanupExpiredSessions() {
    const now = Date.now();
    for (const [path, session] of sessions.entries()) {
        if (now - session.lastActivity > SESSION_TIMEOUT_MS) {
            sessions.delete(path);
            console.log(`[cleanup] Session expired: /radar/${path}`);
        }
    }
}

function parseUrl(url) {
    const [pathname, queryString] = url.split("?");
    const params = new URLSearchParams(queryString || "");
    return { pathname, params };
}

function parseBody(req) {
    return new Promise((resolve) => {
        let body = "";
        req.on("data", (chunk) => { body += chunk.toString(); });
        req.on("end", () => resolve(body));
    });
}

function sendResponse(res, statusCode, body, contentType = "application/json") {
    res.writeHead(statusCode, {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end(body);
}

function sendHtml(res, html) {
    sendResponse(res, 200, html, "text/html; charset=utf-8");
}

function getRadarHtml(baseUrl) {
    const htmlPath = path.join(__dirname, "radar.html");
    let html;
    try {
        html = fs.readFileSync(htmlPath, "utf8");
    } catch (err) {
        html = getEmbeddedRadarHtml();
    }
    return html.replace("{{BASE_URL}}", baseUrl || "");
}

function getEmbeddedRadarHtml() {
    try {
        return fs.readFileSync(path.join(__dirname, "radar.html"), "utf8").replace("{{BASE_URL}}", "");
    } catch (err) {
        return "<!DOCTYPE html><html><body><h1>Cloud Radar</h1><p>radar.html not found</p></body></html>";
    }
}

const server = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
        sendResponse(res, 204, "");
        return;
    }

    const { pathname } = parseUrl(req.url);

    if (pathname === "/api/register" && req.method === "POST") {
        let pathId = generateRandomPath();
        while (sessions.has(pathId)) {
            pathId = generateRandomPath();
        }
        sessions.set(pathId, {
            data: null,
            lastActivity: Date.now(),
        });
        console.log(`[register] New session: /radar/${pathId}`);
        sendResponse(res, 200, JSON.stringify({ path: pathId }));
        return;
    }

    const radarPostMatch = pathname.match(/^\/radar\/([a-zA-Z0-9]+)$/);
    if (radarPostMatch && req.method === "POST") {
        const pathId = radarPostMatch[1];
        const body = await parseBody(req);
        const session = sessions.get(pathId);
        if (session) {
            try {
                session.data = JSON.parse(body);
                session.lastActivity = Date.now();
                sendResponse(res, 200, JSON.stringify({ ok: true }));
            } catch (err) {
                sendResponse(res, 400, JSON.stringify({ error: "Invalid JSON" }));
            }
        } else {
            sendResponse(res, 404, JSON.stringify({ error: "Session not found or expired" }));
        }
        return;
    }

    const radarGetMatch = pathname.match(/^\/radar\/([a-zA-Z0-9]+)$/);
    if (radarGetMatch && req.method === "GET") {
        const pathId = radarGetMatch[1];
        const session = sessions.get(pathId);
        if (session) {
            session.lastActivity = Date.now();
            const baseUrl = `http${req.headers["x-forwarded-proto"] === "https" ? "s" : ""}://${req.headers.host || "localhost:" + PORT}`;
            const html = getRadarHtml(baseUrl);
            sendHtml(res, html);
        } else {
            sendResponse(res, 404, JSON.stringify({ error: "Session not found or expired" }));
        }
        return;
    }

    const dataMatch = pathname.match(/^\/api\/radar\/([a-zA-Z0-9]+)\/data$/);
    if (dataMatch && req.method === "GET") {
        const pathId = dataMatch[1];
        const session = sessions.get(pathId);
        if (session) {
            session.lastActivity = Date.now();
            sendResponse(res, 200, JSON.stringify(session.data || {}));
        } else {
            sendResponse(res, 404, JSON.stringify({ error: "Session not found or expired" }));
        }
        return;
    }

    const mapsMatch = pathname.match(/^\/maps\/([a-zA-Z0-9_.-]+)\.png$/);
    if (mapsMatch && req.method === "GET") {
        const mapName = mapsMatch[1];
        const mapPath = path.join(__dirname, "maps", mapName + ".png");
        if (!mapPath.startsWith(path.join(__dirname, "maps"))) {
            sendResponse(res, 400, JSON.stringify({ error: "Invalid path" }));
            return;
        }
        try {
            const img = fs.readFileSync(mapPath);
            sendResponse(res, 200, img, "image/png");
        } catch (err) {
            sendResponse(res, 404, JSON.stringify({ error: "Map not found" }));
        }
        return;
    }

    if (pathname === "/" || pathname === "/health") {
        sendResponse(res, 200, JSON.stringify({
            status: "ok",
            sessions: sessions.size,
            message: "Cloud Radar Server. Use POST /api/register to create a session.",
        }));
        return;
    }

    sendResponse(res, 404, JSON.stringify({ error: "Not found" }));
});

setInterval(cleanupExpiredSessions, CLEANUP_INTERVAL_MS);

server.listen(PORT, HOST, () => {
    console.log(`Cloud Radar Server listening on http://${HOST}:${PORT}`);
    console.log(`  POST /api/register  - Create new session (returns random path)`);
    console.log(`  POST /radar/:path   - Receive radar data from Omega script`);
    console.log(`  GET  /radar/:path   - View radar in browser`);
    console.log(`  Sessions expire after ${SESSION_TIMEOUT_MS / 1000}s of no activity`);
});
