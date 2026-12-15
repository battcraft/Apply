import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { verifyFirebaseBearerToken } from './server/firestoreRest.ts';
import {
  executeMcpTool,
  MCP_TOOLS,
  ZAZEN_DECK_RESOURCE_TEXT,
} from './server/mcpTools.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'zazen-launchpad-mcp' });
  });

  // Public MCP discovery metadata (no user data, no secrets)
  app.get('/mcp/manifest', (_req, res) => {
    res.json({
      serverInfo: {
        name: 'zazen-launchpad-mcp',
        version: '1.0.0',
        protocolVersion: '2025-03-26',
      },
      transport: 'streamable-http',
      auth: {
        type: 'bearer',
        description: 'Requires Firebase Auth ID token in Authorization: Bearer <token>',
      },
      tools: MCP_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
      })),
      resources: [
        {
          uri: 'zazen://deck/summary',
          name: 'ZaZen Robot Fleet Concept Deck v9 Summary',
        },
        {
          uri: 'zazen://pipeline/summary',
          name: 'Live ZaZen Accelerator Pipeline & Reminders',
        },
      ],
    });
  });

  // Standard Model Context Protocol (MCP) JSON-RPC 2.0 endpoint
  app.post('/mcp', async (req, res) => {
    const body = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    const rpcId = body?.id ?? null;
    const method = body?.method;

    if (!body || body.jsonrpc !== '2.0' || !method) {
      res.status(400).json({
        jsonrpc: '2.0',
        id: rpcId,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' },
      });
      return;
    }

    try {
      if (method === 'initialize') {
        res.json({
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            protocolVersion: '2025-03-26',
            capabilities: {
              tools: {},
              resources: {},
            },
            serverInfo: {
              name: 'zazen-launchpad-mcp',
              version: '1.0.0',
            },
          },
        });
        return;
      }

      if (method === 'notifications/initialized' || method === 'ping') {
        if (rpcId === null) {
          res.status(202).end();
          return;
        }
        res.json({ jsonrpc: '2.0', id: rpcId, result: {} });
        return;
      }

      if (method === 'tools/list') {
        res.json({
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            tools: MCP_TOOLS,
          },
        });
        return;
      }

      if (method === 'resources/list') {
        res.json({
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            resources: [
              {
                uri: 'zazen://deck/summary',
                name: 'ZaZen Robot Fleet Concept Deck (v9)',
                description:
                  'Stage-honest facts, build order (Medic -> Scout -> Frost -> Sherpa -> Climber), and safety gates.',
                mimeType: 'text/plain',
              },
              {
                uri: 'zazen://pipeline/summary',
                name: 'ZaZen Accelerator Pipeline Snapshot',
                description: 'Live applications and reminders from Firestore.',
                mimeType: 'application/json',
              },
            ],
          },
        });
        return;
      }

      if (method === 'resources/read') {
        const uri = String(body.params?.uri || '');
        if (uri === 'zazen://deck/summary') {
          res.json({
            jsonrpc: '2.0',
            id: rpcId,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'text/plain',
                  text: ZAZEN_DECK_RESOURCE_TEXT,
                },
              ],
            },
          });
          return;
        }

        if (uri === 'zazen://pipeline/summary') {
          const caller = await verifyFirebaseBearerToken(req.headers.authorization);
          const [apps, reminders] = await Promise.all([
            executeMcpTool(caller, 'list_applications', {}),
            executeMcpTool(caller, 'list_reminders', { includeDismissed: false }),
          ]);
          res.json({
            jsonrpc: '2.0',
            id: rpcId,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify({ apps, reminders }, null, 2),
                },
              ],
            },
          });
          return;
        }

        res.status(404).json({
          jsonrpc: '2.0',
          id: rpcId,
          error: { code: -32602, message: `Unknown resource URI: ${uri}` },
        });
        return;
      }

      if (method === 'tools/call') {
        const caller = await verifyFirebaseBearerToken(req.headers.authorization);
        const toolName = String(body.params?.name || '');
        const toolArgs = (body.params?.arguments || {}) as Record<string, unknown>;
        const toolOutput = await executeMcpTool(caller, toolName, toolArgs);
        res.json({
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(toolOutput, null, 2),
              },
            ],
          },
        });
        return;
      }

      res.status(404).json({
        jsonrpc: '2.0',
        id: rpcId,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCP execution failed.';
      const isAuthErr =
        msg.includes('Missing Authorization') ||
        msg.includes('Token verification') ||
        msg.includes('Invalid bearer') ||
        msg.includes('Verified email');
      res.status(isAuthErr ? 401 : 400).json({
        jsonrpc: '2.0',
        id: rpcId,
        error: {
          code: isAuthErr ? -32001 : -32000,
          message: msg,
        },
      });
    }
  });

  // In-app Gemini Execution Agent powered by the MCP toolset
  app.post('/api/agent/chat', async (req, res) => {
    try {
      const caller = await verifyFirebaseBearerToken(req.headers.authorization);
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run the in-app execution agent.',
        });
        return;
      }

      const body = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };
      const userMessage = String(body?.message || '').trim().slice(0, 4000);
      if (!userMessage) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const historyText = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .map((h) => `${h.role === 'user' ? 'Founder' : 'Agent'}: ${String(h.text).slice(0, 1200)}`)
            .join('\n')
        : '';

      const todayIso = new Date().toISOString().slice(0, 10);
      const systemInstruction = `You are the ZaZen Launchpad Execution Agent operating via Model Context Protocol (MCP) tools against the founder's live Firestore workspace.
Today's date is ${todayIso}.

${ZAZEN_DECK_RESOURCE_TEXT}

Operating rules:
1. Always inspect live workspace records using list_applications or list_reminders before referencing IDs or making updates.
2. When asked to draft application Q&A answers, checklists, reminders, or status updates, actually perform them using the MCP tools (save_document_draft, add_checklist_task, create_reminder, update_application_status) and report the exact changes made.
3. Never invent metrics, funding amounts, or completed robots that are marked [add] or not built yet—always preserve stage honesty (lead with deployed 48V DC freezers + Stitch + ChillOps, and staged Medic kit + Scout inspection service).
4. Keep final summaries concise, factual, and action-focused.`;

      const geminiTools = MCP_TOOLS.map((t) => ({
        type: 'function' as const,
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      }));

      const promptWithHistory = historyText
        ? `Recent conversation context:\n${historyText}\n\nCurrent request:\n${userMessage}`
        : userMessage;

      let currentInput: unknown = promptWithHistory;
      const accumulatedSteps: unknown[] = [
        {
          type: 'user_input',
          content: [{ type: 'text', text: promptWithHistory }],
        },
      ];

      const executedToolReceipts: Array<{
        name: string;
        args: Record<string, unknown>;
        result: unknown;
      }> = [];

      let finalReply = '';
      for (let turn = 0; turn < 6; turn++) {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: currentInput as string,
          system_instruction: systemInstruction,
          tools: geminiTools,
          store: false,
        });

        const steps = interaction.steps ?? [];
        const functionCalls = steps.filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );

        if (functionCalls.length === 0) {
          finalReply = interaction.output_text?.trim() || 'Completed.';
          break;
        }

        const resultSteps = await Promise.all(
          functionCalls.map(async (call) => {
            const args = (call.arguments || {}) as Record<string, unknown>;
            let output: unknown;
            try {
              output = await executeMcpTool(caller, call.name, args);
            } catch (toolErr) {
              output = {
                error: toolErr instanceof Error ? toolErr.message : 'Tool execution error',
              };
            }
            executedToolReceipts.push({
              name: call.name,
              args,
              result: output,
            });
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(output),
            };
          })
        );

        accumulatedSteps.push(...steps, ...resultSteps);
        currentInput = accumulatedSteps;
      }

      if (!finalReply) {
        finalReply =
          'Executed requested MCP actions. Check your dashboard views for updated records.';
      }

      res.json({
        reply: finalReply,
        toolCalls: executedToolReceipts,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent execution failed.';
      const isAuthErr =
        msg.includes('Missing Authorization') ||
        msg.includes('Token verification') ||
        msg.includes('Invalid bearer') ||
        msg.includes('Verified email');
      res.status(isAuthErr ? 401 : 500).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production bundle not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZaZen Launchpad server & MCP listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
