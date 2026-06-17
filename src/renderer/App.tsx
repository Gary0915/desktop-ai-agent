import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Brain,
  Chats,
  ClipboardText,
  Eye,
  FolderOpen,
  GearSix,
  Globe,
  Heartbeat,
  List,
  Paperclip,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  Screencast,
  ShieldCheck,
  Sparkle,
  X
} from "@phosphor-icons/react";
import type { AgentAnswer } from "../main/agent/agentOrchestrator";
import type { FreeModelOption } from "../main/ai/openRouterModels";
import type { ConversationSummary, StoredConversationMessage } from "../main/conversations/conversationStore";
import type { DiagnosticsReport } from "../main/diagnostics/diagnostics";
import type { AttachedDocument } from "../main/knowledge/knowledgeIndex";
import type { CommandSource, RunCommandResult } from "../main/commands/commandTypes";
import type { AppState } from "../shared/ipc";
import { getAgentApi } from "./agentApi";
import { createBubbleDragSession } from "./bubbleDragSession";
import { getDroppedFilePaths } from "./fileDrop";
import {
  cancelOrRemoveImportJob,
  completeImportJob,
  createImportJobs,
  failImportJob,
  startImportJob
} from "./importQueue";
import type { ImportJob } from "./importQueue";

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  sources?: AgentAnswer["sources"];
  contextItems?: AgentAnswer["contextItems"];
  contextText?: string;
}

export function App() {
  const route = window.location.hash.replace("#", "") || "panel";
  if (route === "bubble") {
    return <Bubble />;
  }

  return <Panel />;
}

const agentApi = getAgentApi();

function Bubble() {
  const dragState = useRef<{
    pointerId: number;
    session: ReturnType<typeof createBubbleDragSession>;
  } | null>(null);
  const suppressNextClick = useRef(false);
  const [dragging, setDragging] = useState(false);

  function startDrag(event: React.PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragState.current = {
      pointerId: event.pointerId,
      session: createBubbleDragSession({
        startPointerX: event.screenX,
        startPointerY: event.screenY,
        startWindowX: window.screenX,
        startWindowY: window.screenY
      })
    };
  }

  function moveDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const current = dragState.current;
    if (!current || current.pointerId !== event.pointerId) {
      return;
    }

    const update = current.session.update(event.screenX, event.screenY);
    if (!update.dragging) {
      return;
    }

    setDragging(update.dragging);
    suppressNextClick.current = update.dragging;
    void agentApi.moveBubbleTo(update.x, update.y);
  }

  function endDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const current = dragState.current;
    if (!current || current.pointerId !== event.pointerId) {
      return;
    }

    const finish = current.session.finish();
    dragState.current = null;
    setDragging(false);
    suppressNextClick.current = finish.dragged;
  }

  return (
    <div className="bubble-shell" title="Drag the edge to move. Click the center to open.">
      <button
        className={`bubble ${dragging ? "dragging" : ""}`}
        type="button"
        title="Drag to move. Click to open Desktop AI Agent."
        onClick={() => {
          if (suppressNextClick.current) {
            suppressNextClick.current = false;
            return;
          }
          void agentApi.togglePanel();
        }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={() => {
          dragState.current = null;
          setDragging(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            void agentApi.togglePanel();
          }
        }}
      >
        <Sparkle size={20} weight="fill" />
      </button>
    </div>
  );
}

function Panel() {
  const canceledImportIds = useRef(new Set<string>());
  const [state, setState] = useState<AppState | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>(readyMessages());
  const [input, setInput] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [commandInput, setCommandInput] = useState("");
  const [commandResult, setCommandResult] = useState<RunCommandResult | undefined>();
  const [commandHistory, setCommandHistory] = useState<RunCommandResult[]>([]);
  const [listening, setListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [includeScreen, setIncludeScreen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [attachedDocuments, setAttachedDocuments] = useState<AttachedDocument[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsReport | undefined>();
  const [importJobs, setImportJobs] = useState<ImportJob[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const commandInputRef = useRef<HTMLTextAreaElement>(null);
  const voiceSessionRef = useRef(0);
  const currentConversation = conversations.find((conversation) => conversation.id === activeConversationId);
  const latestContext = [...messages].reverse().find((message) => message.contextItems?.length || message.contextText);

  useEffect(() => {
    void initializePanel();
  }, []);

  useEffect(() => agentApi.onClipboardAnalysisShortcut(() => void analyzeClipboard()), [busy, activeConversationId]);

  useEffect(
    () =>
      agentApi.onCommandShortcut(() => {
        setAdvancedOpen(false);
        window.setTimeout(() => {
          commandInputRef.current?.focus();
          startVoiceInput();
        }, 80);
      }),
    [busy]
  );

  async function initializePanel() {
    const nextState = await agentApi.getState();
    setState(nextState);
    await loadConversationList(nextState.activeConversationId);
  }

  async function refreshState() {
    const nextState = await agentApi.getState();
    setState(nextState);
    return nextState;
  }

  async function loadConversationList(preferredConversationId?: string) {
    const nextConversations = await agentApi.listConversations();
    setConversations(nextConversations);
    const selectedId =
      preferredConversationId ??
      nextConversations.find((conversation) => conversation.status === "active")?.id ??
      nextConversations[0]?.id ??
      "";

    if (selectedId) {
      await loadConversation(selectedId, nextConversations);
    }
  }

  async function loadConversation(id: string, conversationList = conversations) {
    const detail = await agentApi.getConversation(id);
    setActiveConversationId(id);
    setMessages(messagesFromStored(detail.messages));
    setAttachedDocuments(await agentApi.listConversationDocuments(id));
    if (!conversationList.some((conversation) => conversation.id === id)) {
      await loadConversationList(id);
    }
  }

  async function ask() {
    const question = input.trim();
    if (!question || busy) {
      return;
    }

    setInput("");
    setBusy(true);
    setError("");
    setMessages((current) => [...current, { role: "user", content: question }]);

    try {
      const answer = await agentApi.ask({
        question,
        useWebSearch,
        includeScreen,
        conversationId: activeConversationId || undefined
      });
      if (answer.conversationId) {
        setActiveConversationId(answer.conversationId);
      }
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: answer.content,
          sources: answer.sources,
          contextItems: answer.contextItems,
          contextText: answer.contextText
        }
      ]);
      await loadConversationList(answer.conversationId ?? activeConversationId);
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      setMessages((current) => [
        ...current,
        {
          role: "system",
          content: `Request failed: ${message}`
        }
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function runDailyCommand(text = commandInput, source: CommandSource = "typed") {
    const transcript = text.trim();
    if (!transcript || busy) {
      return;
    }

    setBusy(true);
    setError("");
    setVoiceStatus("");
    setCommandInput(transcript);

    try {
      const result = await agentApi.runCommand({ text: transcript, source });
      setCommandResult(result);
      setCommandHistory((current) => [result, ...current].slice(0, 6));
      if (result.status === "error") {
        setError(result.message);
      }
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      const result: RunCommandResult = {
        status: "error",
        intent: "unknown",
        transcript,
        message
      };
      setCommandResult(result);
      setCommandHistory((current) => [result, ...current].slice(0, 6));
    } finally {
      setBusy(false);
    }
  }

  async function openFileLocation(path: string) {
    setError("");
    try {
      await agentApi.openFileLocation(path);
      setCommandResult((current) => (current ? { ...current, message: "已開啟所在資料夾。" } : current));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function copyResultText(text: string) {
    setError("");
    try {
      await agentApi.copyText(text);
      setCommandResult((current) => (current ? { ...current, message: "已複製到剪貼簿。" } : current));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function openAppCandidate(path: string) {
    setError("");
    try {
      const message = await agentApi.openAppCandidate(path);
      setCommandResult((current) =>
        current ? { ...current, status: "success", message, confirmationRequired: false } : current
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function startVoiceInput() {
    if (busy || listening) {
      return;
    }

    const sessionId = voiceSessionRef.current + 1;
    voiceSessionRef.current = sessionId;
    setVoiceStatus("正在聽... 請說一句指令");
    setListening(true);
    setError("");

    try {
      const result = await agentApi.transcribeVoice({
        language: navigator.language?.startsWith("zh") ? navigator.language : "zh-TW",
        timeoutMs: 8_000
      });
      if (voiceSessionRef.current !== sessionId) {
        return;
      }

      if (!result.text.trim()) {
        setVoiceStatus(result.error ? `語音輸入失敗：${result.error}` : "沒有聽到內容，可以再按一次或改用打字。");
        commandInputRef.current?.focus();
        return;
      }

      setCommandInput(result.text);
      setVoiceStatus(`聽到：${result.text}`);
      await runDailyCommand(result.text, "voice");
    } catch (err) {
      if (voiceSessionRef.current === sessionId) {
        setVoiceStatus(`語音輸入失敗：${(err as Error).message}`);
        commandInputRef.current?.focus();
      }
    } finally {
      if (voiceSessionRef.current === sessionId) {
        setListening(false);
      }
    }
  }

  function stopVoiceInput() {
    voiceSessionRef.current += 1;
    setListening(false);
    setVoiceStatus("已停止聆聽。");
  }

  async function analyzeClipboard() {
    if (busy) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const result = await agentApi.analyzeClipboard();
      setMessages((current) => [
        ...current,
        {
          role: "user",
          content: `Analyze clipboard:\n${result.preview}`
        },
        {
          role: "assistant",
          content: result.answer.content,
          sources: result.answer.sources,
          contextItems: result.answer.contextItems,
          contextText: result.answer.contextText
        }
      ]);
      if (result.answer.conversationId) {
        await loadConversationList(result.answer.conversationId);
      }
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      setMessages((current) => [
        ...current,
        {
          role: "system",
          content: `Clipboard analysis failed: ${message}`
        }
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function importDroppedFiles(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const filePaths = getDroppedFilePaths(event.dataTransfer.files, agentApi.getDroppedFilePath);

    await importFilePaths(filePaths);
  }

  async function selectFiles() {
    setError("");
    try {
      await importFilePaths(await agentApi.selectFiles());
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      setMessages((current) => [...current, { role: "system", content: `File selection failed: ${message}` }]);
    }
  }

  async function importFilePaths(filePaths: string[]) {
    if (!filePaths.length) {
      return;
    }

    setError("");
    const jobs = createImportJobs(filePaths);
    setImportJobs((current) => [...jobs, ...current].slice(0, 12));

    for (const job of jobs) {
      if (canceledImportIds.current.has(job.id)) {
        continue;
      }

      setImportJobs((current) => startImportJob(current, job.id));
      try {
        const imported = await agentApi.importFiles([job.filePath], activeConversationId || undefined);
        if (canceledImportIds.current.has(job.id)) {
          continue;
        }
        const document = imported[0];
        setImportJobs((current) =>
          completeImportJob(current, job.id, document ? `Attached to chat - ${document.chunkCount} chunks` : "Attached to chat")
        );
        if (activeConversationId) {
          setAttachedDocuments(await agentApi.listConversationDocuments(activeConversationId));
        }
      } catch (err) {
        if (canceledImportIds.current.has(job.id)) {
          continue;
        }
        const message = (err as Error).message;
        setImportJobs((current) => failImportJob(current, job.id, message));
        setError(message);
      }
    }
  }

  function cancelImportJob(id: string) {
    const job = importJobs.find((item) => item.id === id);
    if (job?.status === "waiting" || job?.status === "importing") {
      canceledImportIds.current.add(id);
    } else {
      canceledImportIds.current.delete(id);
    }
    setImportJobs((current) => cancelOrRemoveImportJob(current, id));
  }

  async function openVault() {
    setError("");
    try {
      await agentApi.openVault();
      setMessages((current) => [...current, { role: "system", content: "Opened the vault folder." }]);
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      setMessages((current) => [...current, { role: "system", content: `Vault open failed: ${message}` }]);
    }
  }

  async function createNewChat() {
    setError("");
    try {
      const conversation = await agentApi.createConversation();
      await loadConversationList(conversation.id);
      setMessages(readyMessages());
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function pauseCurrentChat() {
    if (!activeConversationId) {
      return;
    }

    setError("");
    try {
      await agentApi.pauseConversation(activeConversationId);
      await loadConversationList(activeConversationId);
      setMessages((current) => [...current, { role: "system", content: "Conversation paused." }]);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function resumeChat(id: string) {
    setError("");
    try {
      const conversation = await agentApi.resumeConversation(id);
      await loadConversationList(conversation.id);
      setHistoryOpen(false);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function archiveChat(id: string) {
    setError("");
    try {
      await agentApi.archiveConversation(id);
      await loadConversationList(id === activeConversationId ? undefined : activeConversationId);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function openDiagnostics() {
    setDiagnosticsOpen(true);
    setError("");
    try {
      setDiagnostics(await agentApi.getDiagnostics());
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!advancedOpen) {
    return (
      <main className="panel daily-panel">
        <header className="topbar daily-topbar">
          <div>
            <p className="eyebrow">Desktop AI Agent</p>
            <h1>日常助手</h1>
            <p className="chat-meta">快捷鍵 Ctrl + Alt + Space</p>
          </div>
          <div className="window-actions">
            <button className="icon-button" type="button" title="Advanced" onClick={() => setAdvancedOpen(true)}>
              <Brain size={19} />
            </button>
            <button className="icon-button" type="button" title="Settings" onClick={() => setSettingsOpen(true)}>
              <GearSix size={19} />
            </button>
            <button className="icon-button" type="button" title="Hide" onClick={() => agentApi.hidePanel()}>
              <X size={19} />
            </button>
          </div>
        </header>

        <section className="daily-hero">
          <Sparkle size={28} weight="fill" />
          <div>
            <p className="eyebrow">Ask once, act locally</p>
            <h2>今天要我幫你做什麼？</h2>
          </div>
        </section>

        <section className="daily-command-box">
          <textarea
            ref={commandInputRef}
            value={commandInput}
            placeholder="例如：打開 YouTube、找最近的 PDF、30 分鐘後提醒我休息、把現在畫面記下來"
            onChange={(event) => setCommandInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                void runDailyCommand();
              }
            }}
          />
          <div className="daily-actions">
            <button
              className={`ghost-button ${listening ? "active" : ""}`}
              type="button"
              disabled={busy}
              onClick={listening ? stopVoiceInput : startVoiceInput}
            >
              <Sparkle size={17} weight={listening ? "fill" : "regular"} />
              {listening ? "Stop" : "Voice"}
            </button>
            <button className="send-button" type="button" disabled={busy || !commandInput.trim()} onClick={() => void runDailyCommand()}>
              <Brain size={18} weight="fill" />
              Run
            </button>
          </div>
          {voiceStatus ? <p className="voice-status">{voiceStatus}</p> : null}
        </section>

        <section className="quick-command-grid" aria-label="Quick commands">
          <QuickCommand icon={<Globe size={18} />} label="打開 YouTube" onClick={() => void runDailyCommand("打開 YouTube", "typed")} />
          <QuickCommand icon={<FolderOpen size={18} />} label="找最近的 PDF" onClick={() => void runDailyCommand("找最近的 PDF", "typed")} />
          <QuickCommand icon={<Heartbeat size={18} />} label="30 分鐘後提醒我休息" onClick={() => void runDailyCommand("30 分鐘後提醒我休息", "typed")} />
          <QuickCommand icon={<Screencast size={18} />} label="把現在畫面記下來" onClick={() => void runDailyCommand("把現在畫面記下來", "typed")} />
        </section>

        {busy ? <div className="skeleton">Running command</div> : null}
        {commandResult ? (
          <DailyCommandResult
            result={commandResult}
            onCopyText={(text) => void copyResultText(text)}
            onOpenAppCandidate={(path) => void openAppCandidate(path)}
            onOpenFileLocation={(path) => void openFileLocation(path)}
          />
        ) : null}
        {error ? <div className="error">{error}</div> : null}

        {commandHistory.length ? (
          <section className="daily-history">
            <p className="eyebrow">Recent</p>
            {commandHistory.map((result, index) => (
              <button className="history-command" type="button" key={`${result.transcript}-${index}`} onClick={() => setCommandInput(result.transcript)}>
                <span>{result.transcript}</span>
                <strong>{result.status}</strong>
              </button>
            ))}
          </section>
        ) : null}

        {settingsOpen && state ? (
          <SettingsDialog
            state={state}
            onClose={() => setSettingsOpen(false)}
            onSaved={(nextState) => {
              setState(nextState);
              setSettingsOpen(false);
              setCommandResult({
                status: "success",
                intent: "unknown",
                transcript: "settings",
                message: "Settings saved."
              });
            }}
          />
        ) : null}
      </main>
    );
  }

  return (
    <main className="panel" onDragOver={(event) => event.preventDefault()} onDrop={importDroppedFiles}>
      <header className="topbar">
        <div>
          <p className="eyebrow">Desktop AI Agent</p>
          <h1>{currentConversation?.title ?? "Local overlay"}</h1>
          <p className="chat-meta">{currentConversation?.status ?? "active"} chat</p>
        </div>
        <div className="window-actions">
          <button className="icon-button" type="button" title="New chat" onClick={() => void createNewChat()}>
            <PlusCircle size={19} />
          </button>
          <button className="icon-button" type="button" title="Daily assistant" onClick={() => setAdvancedOpen(false)}>
            <Sparkle size={19} />
          </button>
          <button
            className="icon-button"
            type="button"
            title={currentConversation?.status === "paused" ? "Resume chat" : "Pause chat"}
            onClick={() =>
              currentConversation?.status === "paused"
                ? void resumeChat(activeConversationId)
                : void pauseCurrentChat()
            }
          >
            {currentConversation?.status === "paused" ? <PlayCircle size={19} /> : <PauseCircle size={19} />}
          </button>
          <button className="icon-button" type="button" title="Chat history" onClick={() => setHistoryOpen(true)}>
            <Chats size={19} />
          </button>
          <button className="icon-button" type="button" title="Context inspector" onClick={() => setContextOpen(true)}>
            <Eye size={19} />
          </button>
          <button className="icon-button" type="button" title="Health check" onClick={() => void openDiagnostics()}>
            <Heartbeat size={19} />
          </button>
          <button className="icon-button" type="button" title="Settings" onClick={() => setSettingsOpen(true)}>
            <GearSix size={19} />
          </button>
          <button className="icon-button" type="button" title="Hide" onClick={() => agentApi.hidePanel()}>
            <X size={19} />
          </button>
        </div>
      </header>

      <section className="status-strip">
        <StatusItem icon={<ShieldCheck size={17} />} label="Model" value={state?.settings.model ?? "openrouter/free"} />
        <StatusItem icon={<FolderOpen size={17} />} label="Vault" value={state?.settings.vaultRoot ?? "Loading"} />
        <StatusItem icon={<List size={17} />} label="Files" value={String(attachedDocuments.length)} />
      </section>

      <section className="messages" aria-live="polite">
        {messages.map((message, index) => (
          <article className={`message ${message.role}`} key={`${message.role}-${index}`}>
            <div className="message-label">{message.role}</div>
            <p>{message.content}</p>
            {message.sources?.length ? <SourceList sources={message.sources} /> : null}
            {message.contextItems?.length ? (
              <button className="context-link" type="button" onClick={() => setContextOpen(true)}>
                Context used: {message.contextItems.length}
              </button>
            ) : null}
          </article>
        ))}
        {busy ? <div className="skeleton">Thinking with local context</div> : null}
      </section>

      {error ? <div className="error">{error}</div> : null}

      <section className="composer">
        <textarea
          value={input}
          placeholder="Ask about a document, the current screen, or a web result"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              void ask();
            }
          }}
        />
        <div className="composer-actions">
          <Toggle active={useWebSearch} icon={<Globe size={17} />} label="Search" onClick={() => setUseWebSearch(!useWebSearch)} />
          <Toggle
            active={includeScreen}
            icon={<Screencast size={17} />}
            label="Screen"
            onClick={() => setIncludeScreen(!includeScreen)}
          />
          <button className="ghost-button" type="button" disabled={busy} onClick={() => void analyzeClipboard()}>
            <ClipboardText size={17} />
            Clipboard
          </button>
          <button className="ghost-button" type="button" disabled={busy} onClick={() => void selectFiles()}>
            <Paperclip size={17} />
            Files
          </button>
          <button className="ghost-button" type="button" onClick={() => void openVault()}>
            <FolderOpen size={17} />
            Vault
          </button>
          <button className="send-button" type="button" disabled={busy || !input.trim()} onClick={() => void ask()}>
            <Brain size={18} weight="fill" />
            Ask
          </button>
        </div>
      </section>

      <div className="drop-hint">
        <Paperclip size={15} />
        Drop PDF, DOCX, TXT, CSV, XLSX, PPTX, or images to index them.
      </div>
      {importJobs.length ? <ImportQueue jobs={importJobs} onCancel={cancelImportJob} /> : null}

      {settingsOpen && state ? (
        <SettingsDialog
          state={state}
          onClose={() => setSettingsOpen(false)}
          onSaved={(nextState) => {
            setState(nextState);
            setSettingsOpen(false);
            setMessages((current) => [
              ...current,
              {
                role: "system",
                content: "Settings saved. API keys are stored locally; try asking a question now."
              }
            ]);
          }}
        />
      ) : null}
      {historyOpen ? (
        <HistoryDialog
          conversations={conversations}
          activeConversationId={activeConversationId}
          onClose={() => setHistoryOpen(false)}
          onResume={(id) => void resumeChat(id)}
          onArchive={(id) => void archiveChat(id)}
        />
      ) : null}
      {contextOpen ? (
        <ContextDialog message={latestContext} onClose={() => setContextOpen(false)} />
      ) : null}
      {diagnosticsOpen ? (
        <DiagnosticsDialog
          diagnostics={diagnostics}
          onRefresh={() => void openDiagnostics()}
          onClose={() => setDiagnosticsOpen(false)}
        />
      ) : null}
    </main>
  );
}

function StatusItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="status-item">
      {icon}
      <div>
        <span>{label}</span>
        <strong title={value}>{value}</strong>
      </div>
    </div>
  );
}

function Toggle({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button className={`toggle ${active ? "active" : ""}`} type="button" onClick={onClick}>
      {icon}
      {label}
    </button>
  );
}

function QuickCommand({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button className="quick-command" type="button" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function DailyCommandResult({
  result,
  onCopyText,
  onOpenAppCandidate,
  onOpenFileLocation
}: {
  result: RunCommandResult;
  onCopyText: (text: string) => void;
  onOpenAppCandidate: (path: string) => void;
  onOpenFileLocation: (path: string) => void;
}) {
  return (
    <section className={`daily-result ${result.status}`}>
      <div>
        <p className="eyebrow">{result.intent}</p>
        <h2>{result.message}</h2>
        <span>{result.transcript}</span>
      </div>
      {result.results?.length ? (
        <ul className="command-results">
          {result.results.map((item, index) => (
            <li key={`${item.name}-${index}`}>
              <div className="command-result-main">
                <strong>{item.name}</strong>
                <span>{"directory" in item ? item.directory : item.path}</span>
              </div>
              <div className="command-result-actions">
                {"directory" in item ? (
                  <button className="mini-action" type="button" onClick={() => onOpenFileLocation(item.path)}>
                    <FolderOpen size={14} />
                    開啟資料夾
                  </button>
                ) : (
                  <button className="mini-action" type="button" onClick={() => onOpenAppCandidate(item.path)}>
                    <PlayCircle size={14} />
                    開啟
                  </button>
                )}
                <button className="mini-action" type="button" onClick={() => onCopyText(item.path)}>
                  <ClipboardText size={14} />
                  複製路徑
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {result.reminder ? (
        <p className="command-detail">提醒時間：{new Date(result.reminder.dueAt).toLocaleString("zh-TW")}</p>
      ) : null}
      {result.notePath ? <p className="command-detail">筆記：{result.notePath}</p> : null}
    </section>
  );
}

function SourceList({ sources }: { sources: AgentAnswer["sources"] }) {
  return (
    <ul className="sources">
      {sources.map((source) => (
        <li key={`${source.type}-${source.url}`}>
          <span>{source.type}</span>
          <strong title={source.url}>{source.title}</strong>
        </li>
      ))}
    </ul>
  );
}

function ImportQueue({ jobs, onCancel }: { jobs: ImportJob[]; onCancel: (id: string) => void }) {
  return (
    <section className="import-queue" aria-label="Import queue">
      {jobs.map((job) => (
        <div className={`import-job ${job.status}`} key={job.id}>
          <strong title={job.filePath}>{job.name}</strong>
          <span>{job.status}</span>
          <small>{job.detail}</small>
          <button
            className="icon-button mini-button"
            type="button"
            title={job.status === "waiting" || job.status === "importing" ? "Cancel import" : "Remove from queue"}
            onClick={() => onCancel(job.id)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </section>
  );
}

function HistoryDialog({
  conversations,
  activeConversationId,
  onClose,
  onResume,
  onArchive
}: {
  conversations: ConversationSummary[];
  activeConversationId: string;
  onClose: () => void;
  onResume: (id: string) => void;
  onArchive: (id: string) => void;
}) {
  return (
    <div className="dialog-backdrop">
      <section className="dialog" role="dialog" aria-modal="true" aria-label="Chat history">
        <header>
          <div>
            <p className="eyebrow">Chats</p>
            <h2>History</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </header>
        <div className="conversation-list">
          {conversations.map((conversation) => (
            <article className="conversation-row" key={conversation.id}>
              <div>
                <strong>{conversation.title}</strong>
                <span>
                  {conversation.status} - {conversation.messageCount} messages
                </span>
              </div>
              <div className="row-actions">
                <button
                  className="icon-button"
                  type="button"
                  title="Resume"
                  disabled={conversation.id === activeConversationId && conversation.status === "active"}
                  onClick={() => onResume(conversation.id)}
                >
                  <PlayCircle size={17} />
                </button>
                <button className="icon-button" type="button" title="Archive" onClick={() => onArchive(conversation.id)}>
                  <Archive size={17} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function ContextDialog({ message, onClose }: { message?: ChatMessage; onClose: () => void }) {
  return (
    <div className="dialog-backdrop">
      <section className="dialog wide-dialog" role="dialog" aria-modal="true" aria-label="Context inspector">
        <header>
          <div>
            <p className="eyebrow">Inspector</p>
            <h2>Context</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </header>
        {message?.contextItems?.length ? (
          <div className="context-stack">
            {message.contextItems.map((item) => (
              <article className="context-item" key={item.id}>
                <header>
                  <strong>
                    {item.id} - {item.title}
                  </strong>
                  <span>{item.type}</span>
                </header>
                <p>{item.content}</p>
              </article>
            ))}
            {message.contextText ? (
              <details>
                <summary>Final context text</summary>
                <pre>{message.contextText}</pre>
              </details>
            ) : null}
          </div>
        ) : (
          <p className="empty-state">No context has been captured for the latest assistant message.</p>
        )}
      </section>
    </div>
  );
}

function DiagnosticsDialog({
  diagnostics,
  onRefresh,
  onClose
}: {
  diagnostics?: DiagnosticsReport;
  onRefresh: () => void;
  onClose: () => void;
}) {
  return (
    <div className="dialog-backdrop">
      <section className="dialog" role="dialog" aria-modal="true" aria-label="Health check">
        <header>
          <div>
            <p className="eyebrow">System</p>
            <h2>Health</h2>
          </div>
          <div className="row-actions">
            <button className="icon-button" type="button" onClick={onRefresh} title="Refresh">
              <Heartbeat size={18} />
            </button>
            <button className="icon-button" type="button" onClick={onClose} title="Close">
              <X size={18} />
            </button>
          </div>
        </header>
        {diagnostics ? (
          <div className="diagnostics-list">
            {diagnostics.checks.map((check) => (
              <article className={`diagnostic ${check.status}`} key={check.id}>
                <strong>{check.label}</strong>
                <span>{check.status}</span>
                <p>{check.detail}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-state">Loading diagnostics...</p>
        )}
      </section>
    </div>
  );
}

function SettingsDialog({
  state,
  onClose,
  onSaved
}: {
  state: AppState;
  onClose: () => void;
  onSaved: (state: AppState) => void;
}) {
  const [model, setModel] = useState(state.settings.model);
  const [dailyRequestLimit, setDailyRequestLimit] = useState(String(state.settings.dailyRequestLimit));
  const [vaultRoot, setVaultRoot] = useState(state.settings.vaultRoot);
  const [launchAtLogin, setLaunchAtLogin] = useState(state.settings.launchAtLogin);
  const [openRouterKey, setOpenRouterKey] = useState("");
  const [tavilyKey, setTavilyKey] = useState("");
  const [freeModels, setFreeModels] = useState<FreeModelOption[]>([]);
  const [modelLoadError, setModelLoadError] = useState("");
  const [error, setError] = useState("");
  const hasKeys = useMemo(
    () => ({
      openRouter: state.hasOpenRouterKey ? "Saved" : "Not set",
      tavily: state.hasTavilyKey ? "Saved" : "Not set"
    }),
    [state]
  );
  const modelOptions = useMemo(() => modelOptionsWithCurrent(freeModels, model), [freeModels, model]);

  useEffect(() => {
    let active = true;

    agentApi
      .listFreeModels()
      .then((models) => {
        if (!active) {
          return;
        }
        setFreeModels(models);
        setModelLoadError("");
      })
      .catch((err) => {
        if (!active) {
          return;
        }
        setModelLoadError((err as Error).message);
      });

    return () => {
      active = false;
    };
  }, []);

  async function save() {
    setError("");
    try {
      const nextState = await agentApi.saveSettings({
        model,
        dailyRequestLimit: Number(dailyRequestLimit),
        vaultRoot,
        launchAtLogin,
        openRouterKey: openRouterKey || undefined,
        tavilyKey: tavilyKey || undefined
      });
      onSaved(nextState);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="dialog-backdrop">
      <section className="dialog" role="dialog" aria-modal="true" aria-label="Settings">
        <header>
          <div>
            <p className="eyebrow">Controls</p>
            <h2>Settings</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </header>

        <label>
          OpenRouter API key <span>{hasKeys.openRouter}</span>
          <input value={openRouterKey} type="password" placeholder="sk-or-..." onChange={(event) => setOpenRouterKey(event.target.value)} />
        </label>
        <label>
          Tavily API key <span>{hasKeys.tavily}</span>
          <input value={tavilyKey} type="password" placeholder="tvly-..." onChange={(event) => setTavilyKey(event.target.value)} />
        </label>
        <label>
          Free model
          <select value={model} onChange={(event) => setModel(event.target.value)}>
            {modelOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          {modelLoadError ? <span>Could not load free models: {modelLoadError}</span> : null}
        </label>
        <label>
          Manual model ID
          <input value={model} onChange={(event) => setModel(event.target.value)} />
        </label>
        <label>
          Daily request limit
          <input value={dailyRequestLimit} inputMode="numeric" onChange={(event) => setDailyRequestLimit(event.target.value)} />
        </label>
        <label>
          Vault path
          <input value={vaultRoot} onChange={(event) => setVaultRoot(event.target.value)} />
        </label>
        <label className="checkbox-row">
          <input type="checkbox" checked={launchAtLogin} onChange={(event) => setLaunchAtLogin(event.target.checked)} />
          Launch at login
        </label>

        {error ? <div className="error">{error}</div> : null}

        <footer>
          <button className="ghost-button" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="send-button" type="button" onClick={() => void save()}>
            Save
          </button>
        </footer>
      </section>
    </div>
  );
}

function modelOptionsWithCurrent(models: FreeModelOption[], currentModel: string): FreeModelOption[] {
  if (models.some((model) => model.id === currentModel)) {
    return models;
  }

  return [
    {
      id: currentModel,
      name: currentModel
    },
    ...models
  ];
}

function readyMessages(): ChatMessage[] {
  return [
    {
      role: "system",
      content: "Ready. Ask about local documents, your screen, or current web information."
    }
  ];
}

function messagesFromStored(messages: StoredConversationMessage[]): ChatMessage[] {
  if (!messages.length) {
    return readyMessages();
  }

  return messages.map((message) => ({
    role: message.role,
    content: message.content,
    sources: message.sources,
    contextItems: message.contextItems,
    contextText: message.contextText
  }));
}
