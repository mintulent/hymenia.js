# HmJS

The semi-official JavaScript SDK for the Hymenia API. Needs Node 22 or newer.

```js
import { HmJS } from "@mintulent/hmjs";

const client = new HmJS({ token: process.env.TOKEN });

client.on("ready", (user) => console.log(`Logged in as ${user.username}`));
client.on("error", console.error);

client.on("message", async (message) => {
  if (message.content === "!ping") await message.chat.send("Pong!");
});

await client.connect();
```
