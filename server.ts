import http from "http";
import next from "next";
import { Server as SocketIOServer } from "socket.io";
import { getRoomStore } from "./src/lib/server/roomStore";
import { hostChannel, roomChannel, setIO } from "./src/lib/server/io";
import { getLocalLanIp } from "./src/lib/server/network";
import type { ClientToServerEvents, ServerToClientEvents } from "./src/lib/types/events";

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3000", 10);
const hostname = "0.0.0.0";

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// Per-socket simple rate limits for student inputs
const reactionCooldown = new Map<string, number>();
const questionCooldown = new Map<string, number>();

app.prepare().then(() => {
  const httpServer = http.createServer((req, res) => {
    handle(req, res);
  });

  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    path: "/socket.io",
    cors: { origin: "*" },
    maxHttpBufferSize: 5 * 1024 * 1024, // Supports base64 AI illustrations smoothly
  });

  setIO(io);
  const store = getRoomStore();

  // Periodic room TTL cleanup (every 15 minutes)
  setInterval(() => {
    store.cleanupExpired();
  }, 15 * 60 * 1000).unref();

  io.on("connection", (socket) => {
    // Host authentication & room join
    socket.on("host:auth", ({ roomCode, hostToken }, cb) => {
      const code = (roomCode || "").toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) {
        cb?.({ ok: false, error: "Invalid host token or room expired." });
        return;
      }
      socket.join(roomChannel(code));
      socket.join(hostChannel(code));
      const state = store.getPublicState(code);
      const questions = store.getQuestions(code);
      cb?.({ ok: true, state: state ?? undefined, questions });
    });

    // Student join
    socket.on("student:join", ({ roomCode, name }, cb) => {
      const code = (roomCode || "").toUpperCase();
      const state = store.getPublicState(code);
      if (!state) {
        cb?.({ ok: false, error: "Classroom not found. Check the 6-character room code." });
        return;
      }
      socket.join(roomChannel(code));
      const studentCount = store.addStudent(code, socket.id, name);
      io.to(roomChannel(code)).emit("presence:update", { studentCount });
      const hydrated = store.getPublicState(code);
      cb?.({ ok: true, state: hydrated ?? undefined });
    });

    // Live captions
    socket.on("caption:interim", ({ roomCode, hostToken, text }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const captions = store.setInterimCaption(code, text);
      if (captions) io.to(roomChannel(code)).emit("caption:update", captions);
    });

    socket.on("caption:final", ({ roomCode, hostToken, text }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const captions = store.pushFinalCaption(code, text);
      if (captions) io.to(roomChannel(code)).emit("caption:update", captions);
    });

    // Board controls (host only)
    socket.on("board:spotlight", ({ roomCode, hostToken, cardId }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      if (store.setSpotlight(code, cardId)) {
        io.to(roomChannel(code)).emit("board:spotlightChanged", { cardId });
      }
    });

    socket.on("board:deleteCard", ({ roomCode, hostToken, cardId }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const result = store.deleteCard(code, cardId);
      if (result.deleted) {
        io.to(roomChannel(code)).emit("board:cardDeleted", {
          cardId,
          spotlightCardId: result.spotlightCardId,
        });
      }
    });

    socket.on("board:togglePin", ({ roomCode, hostToken, cardId }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const updated = store.togglePin(code, cardId);
      if (updated) {
        io.to(roomChannel(code)).emit("board:cardUpdated", { card: updated });
      }
    });

    socket.on("board:clear", ({ roomCode, hostToken }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      if (store.clearBoard(code)) {
        io.to(roomChannel(code)).emit("board:cleared");
      }
    });

    socket.on("board:freeze", ({ roomCode, hostToken, frozen }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      if (store.setFrozen(code, frozen)) {
        io.to(roomChannel(code)).emit("board:frozen", { frozen });
      }
    });

    socket.on("session:meta", ({ roomCode, hostToken, subject, gradeLevel, title }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const meta = store.updateMeta(code, { subject, gradeLevel, title });
      if (meta) io.to(roomChannel(code)).emit("room:metaUpdated", meta);
    });

    // Smartboard ink & laser pointer (host only)
    socket.on("ink:stroke", ({ roomCode, hostToken, stroke }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      if (store.addInkStroke(code, stroke)) {
        socket.to(roomChannel(code)).emit("ink:strokeBroadcast", stroke);
      }
    });

    socket.on("ink:undo", ({ roomCode, hostToken, cardId }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const strokes = store.undoInkStroke(code, cardId);
      if (strokes) {
        io.to(roomChannel(code)).emit("ink:cardStrokesReplaced", { cardId, strokes });
      }
    });

    socket.on("ink:clear", ({ roomCode, hostToken, cardId }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      if (store.clearInk(code, cardId)) {
        io.to(roomChannel(code)).emit("ink:cardStrokesReplaced", { cardId, strokes: [] });
      }
    });

    socket.on("laser:move", ({ roomCode, hostToken, laser }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      socket.to(roomChannel(code)).emit("laser:broadcast", laser);
    });

    // Student comprehension pulse
    socket.on("student:reaction", ({ roomCode, kind }) => {
      const now = Date.now();
      const last = reactionCooldown.get(socket.id) ?? 0;
      if (now - last < 1500) return;
      reactionCooldown.set(socket.id, now);
      const code = roomCode.toUpperCase();
      const pulse = store.addReaction(code, kind);
      if (pulse) io.to(roomChannel(code)).emit("pulse:update", pulse);
    });

    // Student Q&A (delivered only to Host channel)
    socket.on("student:question", ({ roomCode, author, text }, cb) => {
      const now = Date.now();
      const last = questionCooldown.get(socket.id) ?? 0;
      if (now - last < 3000) {
        cb?.({ ok: false, error: "Please wait a moment before sending another question." });
        return;
      }
      questionCooldown.set(socket.id, now);
      const code = roomCode.toUpperCase();
      const q = store.addQuestion(code, author, text);
      if (!q) {
        cb?.({ ok: false, error: "Could not send question." });
        return;
      }
      io.to(hostChannel(code)).emit("question:received", q);
      cb?.({ ok: true });
    });

    socket.on("question:markAnswered", ({ roomCode, hostToken, questionId }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const updated = store.markQuestionAnswered(code, questionId);
      if (updated) io.to(hostChannel(code)).emit("question:updated", updated);
    });

    // Quick-check live poll voting
    socket.on("quiz:vote", ({ roomCode, cardId, blockIndex, optionIndex }) => {
      const code = roomCode.toUpperCase();
      const poll = store.voteQuiz(code, cardId, blockIndex, optionIndex, socket.id);
      if (poll) io.to(roomChannel(code)).emit("quiz:results", poll);
    });

    socket.on("quiz:control", ({ roomCode, hostToken, cardId, blockIndex, closed, revealAnswer }) => {
      const code = roomCode.toUpperCase();
      if (!store.isHostTokenValid(code, hostToken)) return;
      const poll = store.controlQuiz(code, cardId, blockIndex, { closed, revealAnswer });
      if (poll) io.to(roomChannel(code)).emit("quiz:results", poll);
    });

    socket.on("disconnect", () => {
      reactionCooldown.delete(socket.id);
      questionCooldown.delete(socket.id);
      const affected = store.removeStudent(socket.id);
      for (const item of affected) {
        io.to(roomChannel(item.code)).emit("presence:update", {
          studentCount: item.studentCount,
        });
      }
    });
  });

  httpServer.listen(port, hostname, () => {
    const lanIp = getLocalLanIp();
    console.log(`\n  Chalkwave AI server running!`);
    console.log(`  Local:   http://localhost:${port}`);
    if (lanIp) {
      console.log(`  LAN:     http://${lanIp}:${port}  (share on classroom Wi-Fi)`);
    }
    console.log("");
  });
});
