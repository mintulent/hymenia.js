import { EventEmitter } from "node:events";
import { request } from "./request.js";
import { Chat, Message, Space } from "./structures.js";

const PING_MS = 30_000;
const MAX_RECONNECT_MS = 30_000;

export class HmJS extends EventEmitter {
  #token;
  #socket = null;
  #ping = null;
  #retry = null;
  #failures = 0;
  #closed = true;

  constructor({ token, baseURL = "https://api.hymenia.com", timeout = 15000 } = {}) {
    super({ captureRejections: true });
    if (typeof token !== "string" || !token.trim()) throw new TypeError("An app token is required");

    this.#token = token.trim();
    this.baseURL = baseURL.replace(/\/+$/, "");
    this.timeout = timeout;
    this.user = null;
  }

  request(path, options = {}) {
    return request(`${this.baseURL}/api/v2${path}`, {
      timeout: this.timeout,
      ...options,
      headers: { ...options.headers, Authorization: `App ${this.#token}` },
    });
  }

  async connect() {
    if (!this.#closed) return this;
    this.#closed = false;
    try {
      await this.#open();
    } catch (error) {
      this.disconnect();
      throw error;
    }
    return this;
  }

  disconnect() {
    this.#closed = true;
    clearTimeout(this.#retry);
    clearInterval(this.#ping);
    this.#socket?.close();
    this.#socket = null;
  }

  async spaces() {
    const { spaces } = await this.request("/spaces");
    return spaces.map((space) => new Space(this, space));
  }

  async space(id) {
    const { space } = await this.request(`/spaces/${encodeURIComponent(id)}`);
    return new Space(this, space);
  }

  async chat(id) {
    const { chat } = await this.request(`/chats/chats/${encodeURIComponent(id)}`);
    return new Chat(this, chat);
  }

  async #open() {
    this.user = (await this.request("/apps/me")).app;
    if (this.#closed) return;

    const socket = new WebSocket(`${this.baseURL.replace(/^http/, "ws")}/ws`, {
      headers: { Authorization: `App ${this.#token}` },
    });
    this.#socket = socket;

    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("close", () => reject(new Error("Could not open the live connection")), { once: true });
      socket.addEventListener("error", () => reject(new Error("Could not open the live connection")), { once: true });
    });

    this.#failures = 0;
    this.#ping = setInterval(() => socket.send("ping"), PING_MS);
    socket.addEventListener("message", (event) => this.#receive(event.data));
    socket.addEventListener("close", () => {
      clearInterval(this.#ping);
      if (this.#closed) return;
      this.emit("disconnect");
      this.#reconnect();
    });
    this.emit("ready", this.user);
  }

  #reconnect() {
    const delay = Math.min(1000 * 2 ** this.#failures++, MAX_RECONNECT_MS);
    this.#retry = setTimeout(async () => {
      try {
        await this.#open();
      } catch (error) {
        if (this.#closed) return;
        // bad token, retrying won't help
        if (error.status === 401) {
          this.disconnect();
          this.emit("error", error);
        } else {
          this.#reconnect();
        }
      }
    }, delay);
  }

  #receive(raw) {
    if (raw === "pong") return;
    const { type, data } = JSON.parse(raw);

    if (type === "message.deleted") {
      this.emit("messageDelete", { id: data.id, chatId: data.chatId });
      return;
    }

    const event = { "message.created": "message", "message.updated": "messageEdit" }[type];
    // ignore our own messages
    if (event && data.authorActorId !== this.user.actorId) this.emit(event, new Message(this, data));
  }
}
