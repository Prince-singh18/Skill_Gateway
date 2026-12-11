"use strict";

const express = require("express");

module.exports = function createSkillBotRouter(mysqlConnection) {
  if (!mysqlConnection) {
    throw new Error("SkillBot requires the existing MySQL connection.");
  }

  // Reuse the existing mysql2 connection; do not create another connection.
  const db =
    typeof mysqlConnection.promise === "function"
      ? mysqlConnection.promise()
      : mysqlConnection;

  if (typeof db.execute !== "function") {
    throw new Error(
      "SkillBot requires a mysql2 promise connection with execute()."
    );
  }

  const router = express.Router();

  // LOCAL OLLAMA CONFIGURATION
  // Override these in .env only if Ollama uses a different host/model.
  const OLLAMA_BASE_URL = (
    process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434"
  ).replace(/\/+$/, "");

  const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2";

  const OLLAMA_TIMEOUT_MS = Math.max(
    30000,
    Number(process.env.OLLAMA_TIMEOUT_MS) || 120000
  );

  const SYSTEM_PROMPT = `
You are SkillBot, the official AI assistant of Skill Gateway.

Your responsibilities:
- Answer general questions.
- Help with coding, programming, debugging, and technical problem solving.
- Explain concepts step by step in clear, beginner-friendly language.
- Help users understand Skill Gateway website and course features.
- Support both English and natural Hinglish.

Important rules:
- Be friendly, accurate, and practical.
- Use Markdown and fenced code blocks when useful.
- Never invent course, payment, enrollment, certificate, or account information.
- You cannot see the user's private account or database unless the backend explicitly supplies that information.
- For account-specific issues you cannot verify, explain that clearly and direct the user to the official support form.
- Never claim that an action (payment approval, enrollment, password change, etc.) has been completed unless a trusted tool or backend result confirms it.
`;

  // --------------------------------------------------
  // AUTHENTICATION
  // --------------------------------------------------

  function getUserId(req) {
    const id =
      req.session?.user?.id ??
      req.session?.user?.user_id ??
      req.user?.id ??
      req.user?.user_id;

    return id === undefined || id === null || id === ""
      ? null
      : String(id);
  }

  // Supports email/password and Passport Google login.
  router.use((req, res, next) => {
    const userId = getUserId(req);

    const sessionLogin = Boolean(userId && req.session?.user);

    const passportLogin =
      typeof req.isAuthenticated === "function" &&
      req.isAuthenticated();

    if (!userId || (!sessionLogin && !passportLogin)) {
      return res.status(401).json({
        success: false,
        message: "Please login to use SkillBot.",
      });
    }

    next();
  });

  // --------------------------------------------------
  // CONVERT MYSQL HISTORY TO OLLAMA CHAT FORMAT
  // --------------------------------------------------

  function normalizeChatHistory(rows) {
    const normalized = [];

    for (const row of rows) {
      const role =
        row.role === "model" || row.role === "assistant"
          ? "assistant"
          : row.role === "user"
            ? "user"
            : null;

      const message =
        typeof row.message === "string" ? row.message.trim() : "";

      if (!role || !message) continue;

      const previous = normalized[normalized.length - 1];

      if (previous && previous.role === role) {
        previous.content += `\n\n${message}`;
      } else {
        normalized.push({ role, content: message });
      }
    }

    // Ollama chat history should begin with a user message.
    while (normalized.length > 0 && normalized[0].role !== "user") {
      normalized.shift();
    }

    return normalized;
  }

  // --------------------------------------------------
  // LOCAL OLLAMA API REQUEST
  // --------------------------------------------------

  async function askOllama(contents) {
    if (typeof fetch !== "function") {
      const error = new Error(
        "Node.js 18 or newer is required for built-in fetch."
      );
      error.status = 500;
      throw error;
    }

    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...contents,
    ];

    let response;

    try {
      response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          messages,
          stream: false,
          keep_alive: "5m",
          options: {
            num_ctx: 4096,
            num_predict: 1024,
            temperature: 0.7,
          },
        }),
        signal: AbortSignal.timeout(OLLAMA_TIMEOUT_MS),
      });
    } catch (error) {
      const wrapped = new Error(
        error.name === "TimeoutError"
          ? "Ollama took too long to respond."
          : "Could not connect to Ollama. Make sure the Ollama app is running on this Mac."
      );

      wrapped.status = error.name === "TimeoutError" ? 504 : 503;
      wrapped.cause = error;
      throw wrapped;
    }

    let data;

    try {
      data = await response.json();
    } catch {
      const error = new Error("Ollama returned an unreadable response.");
      error.status = 502;
      throw error;
    }

    if (!response.ok) {
      const ollamaMessage =
        data?.error || `Ollama request failed (${response.status}).`;

      console.error("SkillBot Ollama error:", {
        status: response.status,
        model: OLLAMA_MODEL,
        message: ollamaMessage,
      });

      const error = new Error(ollamaMessage);
      error.status = response.status;
      throw error;
    }

    const answer =
      typeof data?.message?.content === "string"
        ? data.message.content.trim()
        : "";

    if (!answer) {
      const error = new Error(
        `Ollama returned an empty response. Check that model "${OLLAMA_MODEL}" is installed.`
      );
      error.status = 502;
      throw error;
    }

    return answer;
  }

  // --------------------------------------------------
  // GET /api/skillbot/conversations
  // --------------------------------------------------

  router.get("/conversations", async (req, res) => {
    try {
      const userId = getUserId(req);

      const [rows] = await db.execute(
        `SELECT id, title, created_at, updated_at
         FROM skillbot_conversations
         WHERE user_id = ?
         ORDER BY updated_at DESC
         LIMIT 50`,
        [userId]
      );

      return res.json({
        success: true,
        conversations: rows,
      });
    } catch (error) {
      console.error("SkillBot conversation list error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to load conversations. Please try again.",
      });
    }
  });

  // --------------------------------------------------
  // GET /api/skillbot/history/:id
  // --------------------------------------------------

  router.get("/history/:id", async (req, res) => {
    try {
      const userId = getUserId(req);
      const conversationId = String(req.params.id || "");

      if (!/^\d+$/.test(conversationId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      // Verify conversation ownership before returning its messages.
      const [owned] = await db.execute(
        `SELECT id
         FROM skillbot_conversations
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [conversationId, userId]
      );

      if (!owned.length) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }

      const [messages] = await db.execute(
        `SELECT id, role, message, created_at
         FROM skillbot_messages
         WHERE conversation_id = ?
         ORDER BY id ASC`,
        [conversationId]
      );

      return res.json({
        success: true,
        messages,
      });
    } catch (error) {
      console.error("SkillBot history error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to load chat history. Please try again.",
      });
    }
  });

  // --------------------------------------------------
  // POST /api/skillbot/chat
  // --------------------------------------------------

  router.post("/chat", async (req, res) => {
    let userMessageSaved = false;

    try {
      const userId = getUserId(req);

      const message =
        typeof req.body?.message === "string"
          ? req.body.message.trim()
          : "";

      let conversationId = req.body?.conversationId ?? null;

      if (!message) {
        return res.status(400).json({
          success: false,
          message: "Please enter a message.",
        });
      }

      if (message.length > 4000) {
        return res.status(400).json({
          success: false,
          message: "Message cannot exceed 4000 characters.",
        });
      }

      // Verify ownership of an existing conversation.
      if (conversationId !== null && conversationId !== "") {
        conversationId = String(conversationId);

        if (!/^\d+$/.test(conversationId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid conversation ID.",
          });
        }

        const [owned] = await db.execute(
          `SELECT id
           FROM skillbot_conversations
           WHERE id = ? AND user_id = ?
           LIMIT 1`,
          [conversationId, userId]
        );

        if (!owned.length) {
          return res.status(404).json({
            success: false,
            message: "Conversation not found.",
          });
        }
      } else {
        // Create a new conversation for this user.
        const title = message.replace(/\s+/g, " ").slice(0, 60) || "New chat";

        const [created] = await db.execute(
          `INSERT INTO skillbot_conversations (user_id, title)
           VALUES (?, ?)`,
          [userId, title]
        );

        conversationId = String(created.insertId);
      }

      // Load recent messages for conversational context.
      const [previousMessages] = await db.execute(
        `SELECT role, message
         FROM skillbot_messages
         WHERE conversation_id = ?
         ORDER BY id DESC
         LIMIT 20`,
        [conversationId]
      );

      previousMessages.reverse();

      const contents = normalizeChatHistory(previousMessages);
      const lastTurn = contents[contents.length - 1];

      if (lastTurn?.role === "user") {
        // Recover an unanswered previous user turn without losing context.
        lastTurn.content += `\n\n${message}`;
      } else {
        contents.push({
          role: "user",
          content: message,
        });
      }

      // Save the user's message before generating the answer.
      await db.execute(
        `INSERT INTO skillbot_messages (conversation_id, role, message)
         VALUES (?, 'user', ?)`,
        [conversationId, message]
      );

      userMessageSaved = true;

      // Generate the answer using the local Ollama model.
      const answer = await askOllama(contents);

      // Save the assistant response.
      await db.execute(
        `INSERT INTO skillbot_messages (conversation_id, role, message)
         VALUES (?, 'model', ?)`,
        [conversationId, answer]
      );

      await db.execute(
        `UPDATE skillbot_conversations
         SET updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ?`,
        [conversationId, userId]
      );

      return res.json({
        success: true,
        conversationId,
        reply: answer,
      });
    } catch (error) {
      console.error("SkillBot chat error:", error);

      let status = 500;
      let responseMessage =
        "SkillBot could not generate a response. Please try again.";

      if (error.status === 504) {
        status = 504;
        responseMessage =
          "The local AI took too long to respond. Try a shorter message or a smaller model.";
      } else if (error.status === 503) {
        status = 503;
        responseMessage =
          "Cannot connect to Ollama. Open the Ollama app on your Mac and make sure the local service is running.";
      } else if (error.status === 502) {
        status = 502;
        responseMessage =
          "Ollama returned an invalid or empty response. Check the model installation and try again.";
      } else if (error.status === 404) {
        status = 503;
        responseMessage =
          `Ollama model "${OLLAMA_MODEL}" was not found. Run: ollama pull ${OLLAMA_MODEL}`;
      }

      return res.status(status).json({
        success: false,
        message: responseMessage,
        userMessageSaved,
      });
    }
  });

  console.log(
    `✅ SkillBot Ollama routes ready (model: ${OLLAMA_MODEL}, URL: ${OLLAMA_BASE_URL})`
  );

  return router;
};
