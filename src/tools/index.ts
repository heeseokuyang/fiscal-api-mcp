// src/tools/index.ts
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { registerDiscoverFiscalTool } from "./discover.js";
import { registerQueryFiscalTool } from "./query.js";
import { registerFiscalMinistryTool } from "./fiscal-ministry.js";
import { registerFiscalStatsTool } from "./fiscal-stats.js";
import { registerFiscalBudgetTool } from "./fiscal-budget.js";
import { registerFiscalSettlementTool } from "./fiscal-settlement.js";
import { registerFiscalProgramTool } from "./fiscal-program.js";

export function registerAllTools(server: McpServer, config: AppConfig): void {
  registerFiscalProgramTool(server, config);
  registerFiscalBudgetTool(server, config);
  registerFiscalSettlementTool(server, config);
  registerFiscalMinistryTool(server, config);
  registerFiscalStatsTool(server, config);
  registerDiscoverFiscalTool(server, config);
  registerQueryFiscalTool(server, config);
}
