// src/index.ts
import 'dotenv/config';
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";

const config = loadConfig();
await createServer(config);
