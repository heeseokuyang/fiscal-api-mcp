// src/tools/index.ts
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";
import { registerDiscoverFiscalTool } from "./discover.js";
import { registerQueryFiscalTool } from "./query.js";
import { registerFiscalMinistryTool } from "./fiscal-ministry.js";
import { registerFiscalStatsTool } from "./fiscal-stats.js";
import { registerFiscalBudgetTool } from "./fiscal-budget.js";
import { registerFiscalSettlementTool } from "./fiscal-settlement.js";
import { registerFiscalProgramTool } from "./fiscal-program.js";

export function registerAllTools(server: McpServer, config: AppConfig): void {
  const client = createFiscalClient(config);
  registerFiscalProgramTool(server, config, client);
  registerFiscalBudgetTool(server, config, client);
  registerFiscalSettlementTool(server, config, client);
  registerFiscalMinistryTool(server, config, client);
  registerFiscalStatsTool(server, config, client);
  registerDiscoverFiscalTool(server, config);
  registerQueryFiscalTool(server, config, client);
}
