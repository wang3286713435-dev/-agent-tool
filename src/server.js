import { listen } from "./api.js";

const app = await listen();
console.log(`BIM content growth agent listening on http://localhost:${app.port}`);
