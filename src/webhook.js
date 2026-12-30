import { request } from "./request.js";

export class Webhook {
  #url;

  constructor(url) {
    this.#url = new URL(url).href.replace(/\/+$/, "");
  }

  async send(content) {
    return (await request(this.#url, { method: "POST", body: { content } })).message;
  }

  async edit(messageId, content) {
    const url = `${this.#url}/messages/${encodeURIComponent(messageId)}`;
    return (await request(url, { method: "PATCH", body: { content } })).message;
  }

  async delete(messageId) {
    await request(`${this.#url}/messages/${encodeURIComponent(messageId)}`, { method: "DELETE" });
  }
}
