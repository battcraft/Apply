import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Play,
  Send,
  Terminal,
  Wrench,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { AcceleratorApplication } from '../types/tracker';

interface AgentMcpViewProps {
  applications: AcceleratorApplication[];
}

interface ToolReceipt {
  name: string;
  args: Record<string, unknown>;
  result: unknown;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolCalls?: ToolReceipt[];
  isError?: boolean;
}

interface McpManifest {
  serverInfo: {
    name: string;
    version: string;
    protocolVersion: string;
  };
  tools: Array<{ name: string; description: string }>;
  resources: Array<{ uri: string; name: string }>;
}

const STARTER_PROMPTS = [
  'Audit all fixed deadlines in the next 45 days and tell me what needs immediate focus.',
  'Draft an AppWorks AW#34 Q&A document in the Vault grounded in ZaZen Deck v9 (Medic + Scout lead).',
  'Create a 3-step checklist under IITM Pravartak for the PRAYAS ₹50L CPS grant proposal.',
  'List all active reminders and flag anything critical for this month.',
];

export const AgentMcpView: React.FC<AgentMcpViewProps> = ({ applications }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [promptInput, setPromptInput] = useState('');
  const [sending, setSending] = useState(false);

  const [manifest, setManifest] = useState<McpManifest | null>(null);
  const [selectedTestTool, setSelectedTestTool] = useState('list_applications');
  const [testArgsJson, setTestArgsJson] = useState('{}');
  const [testOutput, setTestOutput] = useState<string>('');
  const [testingTool, setTestingTool] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const mcpEndpointUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/mcp` : '/mcp';

  useEffect(() => {
    fetch('/mcp/manifest')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setManifest(data as McpManifest);
      })
      .catch(() => {
        // Ignore discovery failure during transient reload
      });
  }, []);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const handleCopyToken = async () => {
    const user = auth.currentUser;
    if (!user) return;
    const token = await user.getIdToken(true);
    await copyText('token', token);
  };

  const handleCopyMcpConfig = async () => {
    const user = auth.currentUser;
    const token = user ? await user.getIdToken(true) : '<FIREBASE_ID_TOKEN>';
    const snippet = JSON.stringify(
      {
        mcpServers: {
          'zazen-launchpad': {
            command: 'npx',
            args: [
              '-y',
              'mcp-remote',
              mcpEndpointUrl,
              '--header',
              `Authorization: Bearer ${token}`,
            ],
          },
        },
      },
      null,
      2
    );
    await copyText('config', snippet);
  };

  const handleSendPrompt = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setPromptInput('');
    setSending(true);

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Sign in with Google first to authorize the agent.');
      }
      const idToken = await currentUser.getIdToken();

      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: clean,
          history: messages.slice(-6).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        toolCalls?: ToolReceipt[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply || 'Done.',
          toolCalls: data.toolCalls || [],
        },
      ]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Agent request failed.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: errMsg,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleRunMcpToolTest = async () => {
    if (testingTool) return;
    setTestingTool(true);
    setTestOutput('');
    try {
      const parsedArgs = JSON.parse(testArgsJson || '{}') as Record<string, unknown>;
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Not signed in.');
      const idToken = await currentUser.getIdToken();

      const res = await fetch('/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: selectedTestTool,
            arguments: parsedArgs,
          },
        }),
      });

      const payload = await res.json();
      setTestOutput(JSON.stringify(payload, null, 2));
    } catch (err) {
      setTestOutput(
        err instanceof Error ? `Error: ${err.message}` : 'Failed to execute MCP tool.'
      );
    } finally {
      setTestingTool(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Built-in Gemini Execution Agent (uses live MCP tools) */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg flex flex-col min-h-[600px]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              ZaZen Execution Agent
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reads your live pipeline ({applications.length} avenues), updates tasks &amp; reminders, and drafts Q&amp;As via MCP tools
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
            MCP Tool Loop
          </span>
        </div>

        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Ask the agent to inspect upcoming deadlines, create checklist deliverables, schedule reminders, or draft submission answers grounded in your ZaZen Fleet Concept Deck v9.
              </p>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  Suggested actions
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSendPrompt(prompt)}
                      className="text-left px-3.5 py-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 hover:border-slate-300 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-4 rounded-lg border text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-slate-50 border-slate-200 text-slate-900 ml-8'
                    : msg.isError
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                      : 'bg-white border-slate-200 text-slate-800 mr-4'
                }`}
              >
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
                  {msg.role === 'user' ? 'Founder' : 'ZaZen Agent'}
                </p>

                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <div className="mb-3 space-y-1.5 border-b border-slate-100 pb-3">
                    {msg.toolCalls.map((tc, idx) => (
                      <div
                        key={`${msg.id}_tc_${idx}`}
                        className="flex items-center gap-2 text-[11px] font-mono text-[#0F4C5C]"
                      >
                        <Wrench className="w-3 h-3 shrink-0" />
                        <span className="font-medium">{tc.name}</span>
                        <span className="text-slate-400 truncate">
                          {JSON.stringify(tc.args)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="whitespace-pre-wrap">{msg.text}</div>
              </div>
            ))
          )}

          {sending && (
            <div className="p-4 rounded-lg border border-slate-200 bg-white text-xs text-slate-500 mr-4">
              Running MCP tools and preparing response...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendPrompt(promptInput);
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-2"
        >
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder="Instruct the agent (e.g., Add a demo task to AppWorks AW#34 and schedule a reminder for Dec 20)..."
            maxLength={4000}
            className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#0F4C5C]"
          />
          <button
            type="submit"
            disabled={sending || !promptInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Run</span>
          </button>
        </form>
      </section>

      {/* Right: External MCP Server Endpoint & Tool Inspector */}
      <section className="lg:col-span-5 space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              MCP Server Connection
            </h2>
            <span className="text-xs font-mono text-slate-500">
              JSON-RPC 2.0
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Connect Cursor, Claude Desktop, or a local CLI agent to your live tracker via Streamable HTTP MCP. Every call enforces your Firebase security rules.
          </p>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-slate-700">
              MCP Endpoint URL
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 text-[11px] font-mono bg-slate-50 border border-slate-200 rounded text-slate-800 truncate">
                {mcpEndpointUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText('url', mcpEndpointUrl)}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'url' ? (
                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'url' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyMcpConfig}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'config' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Terminal className="w-3.5 h-3.5" />
              )}
              <span>
                {copiedKey === 'config'
                  ? 'MCP Config Copied'
                  : 'Copy MCP Client Config'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyToken}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'token' ? (
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copiedKey === 'token' ? 'Token Copied' : 'Copy Session Token'}
              </span>
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Session tokens are scoped to your signed-in Google account and refresh hourly.
          </p>
        </div>

        {/* Interactive MCP Tool Tester */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              MCP Tool Tester
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {manifest?.tools.length ?? 8} tools
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Registered Tool
            </label>
            <select
              value={selectedTestTool}
              onChange={(e) => {
                setSelectedTestTool(e.target.value);
                if (e.target.value === 'get_application_details') {
                  setTestArgsJson(
                    JSON.stringify(
                      { applicationId: applications[0]?.id || 'appworks_aw34' },
                      null,
                      2
                    )
                  );
                } else {
                  setTestArgsJson('{}');
                }
              }}
              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-md bg-white"
            >
              {(
                manifest?.tools || [
                  { name: 'list_applications', description: '' },
                  { name: 'get_application_details', description: '' },
                  { name: 'update_application_status', description: '' },
                  { name: 'add_checklist_task', description: '' },
                  { name: 'toggle_checklist_task', description: '' },
                  { name: 'list_reminders', description: '' },
                  { name: 'create_reminder', description: '' },
                  { name: 'save_document_draft', description: '' },
                ]
              ).map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Arguments (JSON)
            </label>
            <textarea
              rows={3}
              value={testArgsJson}
              onChange={(e) => setTestArgsJson(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
            />
          </div>

          <button
            type="button"
            onClick={handleRunMcpToolTest}
            disabled={testingTool}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{testingTool ? 'Executing...' : 'Test POST /mcp (tools/call)'}</span>
          </button>

          {testOutput && (
            <pre className="p-3 text-[11px] font-mono bg-slate-50 border border-slate-200 rounded max-h-56 overflow-auto text-slate-700">
              {testOutput}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
};
