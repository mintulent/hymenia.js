class Structure {
  #client;

  constructor(client, data) {
    this.#client = client;
    Object.assign(this, data);
  }

  get client() {
    return this.#client;
  }
}

export class Space extends Structure {
  async chats() {
    const { chats } = await this.client.request(`/chats/spaces/${this.id}/chats`);
    return chats.map((chat) => new Chat(this.client, chat));
  }

  async members() {
    return (await this.client.request(`/spaces/${this.id}/members`)).members;
  }
}

export class Chat extends Structure {
  async send(content) {
    const { message } = await this.client.request(`/messages/chats/${this.id}`, {
      method: "POST",
      body: { content },
    });
    return new Message(this.client, message);
  }

  // newest first
  async *history() {
    let query = "";
    while (true) {
      const { messages, hasMore } = await this.client.request(`/messages/chats/${this.id}?limit=100${query}`);
      for (const message of messages) yield new Message(this.client, message);
      if (!hasMore) return;
      const oldest = messages.at(-1);
      query = `&before=${encodeURIComponent(oldest.createdAt)}&beforeId=${oldest.id}`;
    }
  }
}

export class Message extends Structure {
  // only has the id
  get chat() {
    return new Chat(this.client, { id: this.chatId });
  }

  async edit(content) {
    const { message } = await this.client.request(`/messages/${this.id}`, { method: "PATCH", body: { content } });
    return Object.assign(this, message);
  }

  async delete() {
    await this.client.request(`/messages/${this.id}`, { method: "DELETE" });
  }
}
