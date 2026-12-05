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
add('list_skills', "List Bosse's skills, title and pending save offer", '/api/skills');
add('teach_skill', 'Teach Bosse a skill in plain words (text) or structured form; shares the order budget', '/api/skills/teach', {
  text: z.string().max(600).optional(),
  skill: z
    .object({
      name: z.string().max(40),
      when: z.array(z.object({ k: z.string(), op: z.string().optional(), v: z.union([z.number(), z.string()]) })).max(3).optional(),
      steps: z.array(z.object({ type: z.string(), region: z.string().optional(), npc: z.string().optional(), give: z.string().optional(), want: z.string().optional(), repeat: z.number().optional(), ticks: z.number().optional() })).max(12),
    })
    .optional(),
});
add('set_night_plan', 'Set or cancel the standing night plan (side to guard, flee threshold); costs 3 usage', '/api/nightplan', { text: z.string().max(400) });
add('place_structure', 'Place a wall/trap/field near the cabin (x 2-12, y 9-21) or remove one; costs 1 usage plus materials', '/api/build', { type: z.enum(['wall', 'trap', 'field', 'remove']), x: z.number(), y: z.number() });
await server.connect(new StdioServerTransport());
