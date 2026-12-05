import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
const base = process.env.GAME_URL || `http://localhost:${Number(process.env.PORT) || 8787}`,
  tokenHdr =
    process.env.GAME_TOKEN || process.env.GAME_PASSWORD
      ? { authorization: 'Bearer ' + (process.env.GAME_TOKEN || process.env.GAME_PASSWORD) }
      : {};
let server = new McpServer({ name: 'agent-survival', version: '1.0.0' });
function add(name, description, url, schema) {
  server.registerTool(name, { description, ...(schema ? { inputSchema: schema } : {}) }, async (args) => {
    try {
      let r = await fetch(
        base + url,
        schema
          ? {
              method: 'POST',
              headers: { 'content-type': 'application/json', ...tokenHdr },
              body: JSON.stringify(args),
            }
          : { headers: tokenHdr },
      );
      return { content: [{ type: 'text', text: JSON.stringify(await r.json()) }] };
    } catch {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Game server unavailable. Start npm start first.' }],
      };
    }
  });
}
add('status', 'World status', '/api/state');
add('look_around', 'Look around', '/api/look');
add('read_report', 'Read away report', '/api/report');
add('give_order', 'Give Bosse an order', '/api/order', { text: z.string().max(1000) });
await server.connect(new StdioServerTransport());
