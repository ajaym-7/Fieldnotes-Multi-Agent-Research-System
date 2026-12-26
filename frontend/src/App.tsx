import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  AlertCircle,
  ArrowUp,
  BookOpenText,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  FileText,
  FlaskConical,
  Globe2,
  Link2,
  LoaderCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import './App.css'

type StageId = 'search' | 'scrape' | 'report' | 'review'
type StageStatus = 'waiting' | 'running' | 'completed' | 'error'
type StageMap = Record<StageId, StageStatus>

type ResearchResult = {
  search_results: string
  scraper_results: string
  report: string
  critic_report: string
}

type ResearchTurn = {
  id: string
  prompt: string
  results?: ResearchResult
  error?: string
}

type ChatSession = {
  id: string
  title: string
  updatedAt: string
  turns: ResearchTurn[]
}

type ProgressEvent = {
  type: 'progress'
  stage: StageId
  status: 'running' | 'completed'
}

type CompleteEvent = {
  type: 'complete'
  result: ResearchResult
}

type ErrorEvent = {
  type: 'error'
  stage: StageId | null
  message: string
}

type ServerEvent = ProgressEvent | CompleteEvent | ErrorEvent

type ActiveRun = {
  chatId: string
  turnId: string
  stages: StageMap
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

const stageDetails: Array<{
  id: StageId
  title: string
  description: string
  icon: typeof Search
}> = [
  { id: 'search', title: 'Search', description: 'Finding useful sources', icon: Search },
  { id: 'scrape', title: 'Read', description: 'Extracting key details', icon: Globe2 },
  { id: 'report', title: 'Synthesize', description: 'Writing your report', icon: FileText },
  { id: 'review', title: 'Review', description: 'Checking the findings', icon: ShieldCheck },
]

const emptyStages = (): StageMap => ({
  search: 'waiting',
  scrape: 'waiting',
  report: 'waiting',
  review: 'waiting',
})

function createChat(): ChatSession {
  return {
    id: crypto.randomUUID(),
    title: 'New research',
    updatedAt: new Date().toISOString(),
    turns: [],
  }
}

function isChatSession(value: unknown): value is ChatSession {
  if (typeof value !== 'object' || value === null) return false
  const chat = value as Partial<ChatSession>
  return (
    typeof chat.id === 'string' &&
    typeof chat.title === 'string' &&
    typeof chat.updatedAt === 'string' &&
    Array.isArray(chat.turns)
  )
}

function loadWorkspace(): { chats: ChatSession[]; activeChatId: string } {
  try {
    const saved = localStorage.getItem('research-studio-chats')
    if (saved) {
      const parsed: unknown = JSON.parse(saved)
      if (Array.isArray(parsed)) {
        const chats = parsed.filter(isChatSession)
        if (chats.length > 0) {
          return { chats, activeChatId: chats[0].id }
        }
      }
    }
  } catch (error) {
    console.error('Could not restore saved research chats.', error)
  }
  const chat = createChat()
  return { chats: [chat], activeChatId: chat.id }
}

function getSources(results: ResearchResult): string[] {
  const urls = `${results.search_results}\n${results.scraper_results}\n${results.report}`
    .match(/https?:\/\/[^\s<>"')\]]+/g)
    ?.map((url) => url.replace(/[.,;:!?]+$/, '')) ?? []
  return [...new Set(urls)]
}

function updateTurn(
  chats: ChatSession[],
  chatId: string,
  turnId: string,
  updater: (turn: ResearchTurn) => ResearchTurn,
): ChatSession[] {
  return chats.map((chat) =>
    chat.id === chatId
      ? {
          ...chat,
          updatedAt: new Date().toISOString(),
          turns: chat.turns.map((turn) => (turn.id === turnId ? updater(turn) : turn)),
        }
      : chat,
  )
}

function MarkdownContent({ children }: { children: string }) {
  return (
    <div className="markdown-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}

function StageProgress({ stages }: { stages: StageMap }) {
  const completed = Object.values(stages).filter((status) => status === 'completed').length

  return (
    <section className="stage-panel" aria-label="Research pipeline progress" aria-live="polite">
      <div className="stage-panel-heading">
        <div>
          <div className="eyebrow">RESEARCH PIPELINE</div>
          <p>{completed === 4 ? 'Your research is ready' : 'A little curiosity goes a long way'}</p>
        </div>
        <span className="stage-count">{completed}/4 complete</span>
      </div>
      <div className="stage-list">
        {stageDetails.map((stage, index) => {
          const status = stages[stage.id]
          const Icon = stage.icon
          return (
            <div className={`stage-item stage-${status}`} key={stage.id}>
              <div className="stage-icon-wrap">
                {status === 'running' ? (
                  <LoaderCircle className="stage-spinner" size={17} />
                ) : status === 'completed' ? (
                  <Check size={17} />
                ) : status === 'error' ? (
                  <AlertCircle size={17} />
                ) : (
                  <Icon size={17} />
                )}
              </div>
              <div className="stage-copy">
                <span className="stage-title">{stage.title}</span>
                <span className="stage-description">
                  {status === 'running'
                    ? 'In progress'
                    : status === 'completed'
                      ? 'Complete'
                      : status === 'error'
                        ? 'Needs attention'
                        : stage.description}
                </span>
              </div>
              {index < stageDetails.length - 1 && <span className="stage-connector" />}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function ResearchOutput({ turn }: { turn: ResearchTurn }) {
  const [copied, setCopied] = useState(false)

  async function copyReport() {
    if (!turn.results) return
    try {
      await navigator.clipboard.writeText(turn.results.report)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch (error) {
      console.error('Could not copy the report.', error)
    }
  }

  return (
    <article className="turn">
      <div className="question-row">
        <div className="question-avatar"><Sparkles size={15} /></div>
        <div>
          <div className="question-label">Your research question</div>
          <p className="question-text">{turn.prompt}</p>
        </div>
      </div>

      {turn.error && (
        <div className="error-panel" role="alert">
          <AlertCircle size={18} />
          <div>
            <strong>Research stopped before completion</strong>
            <p>{turn.error}</p>
          </div>
        </div>
      )}

      {turn.results && (
        <Card className="result-card">
          <CardHeader className="result-header">
            <div className="result-heading">
              <div className="report-icon"><BookOpenText size={18} /></div>
              <div>
                <div className="result-title">Research brief</div>
                <div className="result-subtitle">Synthesized from search and source analysis</div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="copy-button"
              onClick={() => void copyReport()}
              aria-label={copied ? 'Report copied' : 'Copy report'}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copied' : 'Copy report'}
            </Button>
          </CardHeader>
          <CardContent className="result-content">
            <Tabs defaultValue="report">
              <TabsList className="result-tabs">
                <TabsTrigger value="report"><FileText size={15} /> Report</TabsTrigger>
                <TabsTrigger value="sources">
                  <Link2 size={15} /> Sources
                  <span className="tab-count">{getSources(turn.results).length}</span>
                </TabsTrigger>
                <TabsTrigger value="review"><ShieldCheck size={15} /> Critique</TabsTrigger>
              </TabsList>
              <TabsContent value="report" className="tab-body">
                <MarkdownContent>{turn.results.report}</MarkdownContent>
              </TabsContent>
              <TabsContent value="sources" className="tab-body">
                <div className="source-intro">
                  <Globe2 size={16} />
                  <span>References gathered for this report</span>
                </div>
                {getSources(turn.results).length > 0 ? (
                  <ol className="source-list">
                    {getSources(turn.results).map((url, index) => {
                      let host = url
                      try {
                        host = new URL(url).hostname.replace(/^www\./, '')
                      } catch {
                        // Keep the original URL label when it cannot be parsed.
                      }
                      return (
                        <li key={url}>
                          <span className="source-number">{String(index + 1).padStart(2, '0')}</span>
                          <div className="source-link-content">
                            <a href={url} target="_blank" rel="noreferrer">{host}</a>
                            <span>{url}</span>
                          </div>
                          <a className="source-open" href={url} target="_blank" rel="noreferrer" aria-label={`Open ${host}`}>
                            <Link2 size={15} />
                          </a>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <MarkdownContent>{turn.results.search_results}</MarkdownContent>
                )}
              </TabsContent>
              <TabsContent value="review" className="tab-body">
                <div className="review-intro">
                  <ShieldCheck size={17} />
                  <span>Critical review of the generated report</span>
                </div>
                <MarkdownContent>{turn.results.critic_report}</MarkdownContent>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}
    </article>
  )
}

function App() {
  const [workspace] = useState(loadWorkspace)
  const [chats, setChats] = useState(workspace.chats)
  const [activeChatId, setActiveChatId] = useState(workspace.activeChatId)
  const [query, setQuery] = useState('')
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null)
  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? chats[0]

  useEffect(() => {
    localStorage.setItem('research-studio-chats', JSON.stringify(chats))
  }, [chats])

  function startNewChat() {
    const chat = createChat()
    setChats((current) => [chat, ...current])
    setActiveChatId(chat.id)
    setQuery('')
  }

  function appendProgress(chatId: string, turnId: string, event: ProgressEvent) {
    setActiveRun((current) => {
      if (!current || current.chatId !== chatId || current.turnId !== turnId) return current
      return {
        ...current,
        stages: { ...current.stages, [event.stage]: event.status },
      }
    })
  }

  async function submitResearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const topic = query.trim()
    if (!topic || activeRun || !activeChat) return

    const chatId = activeChat.id
    const turnId = crypto.randomUUID()
    const context = activeChat.turns
      .filter((turn) => turn.results)
      .slice(-4)
      .map((turn) => `Question: ${turn.prompt}\nFindings: ${turn.results?.report ?? ''}`)
      .join('\n\n')
      .slice(-24000)
    const turn: ResearchTurn = { id: turnId, prompt: topic }

    setChats((current) =>
      current.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              title: chat.turns.length === 0 ? topic.slice(0, 42) : chat.title,
              updatedAt: new Date().toISOString(),
              turns: [...chat.turns, turn],
            }
          : chat,
      ),
    )
    setQuery('')
    setActiveRun({ chatId, turnId, stages: emptyStages() })

    try {
      const response = await fetch(`${API_BASE_URL}/api/research`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, context }),
      })
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null)
        const detail =
          typeof body === 'object' && body !== null && 'detail' in body
            ? String(body.detail)
            : `The research service returned ${response.status}.`
        throw new Error(detail)
      }
      if (!response.body) throw new Error('The research service did not return a response stream.')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let completed = false

      while (true) {
        const { value, done } = await reader.read()
        buffer += decoder.decode(value, { stream: !done })
        let boundary = buffer.indexOf('\n\n')

        while (boundary !== -1) {
          const frame = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          boundary = buffer.indexOf('\n\n')
          const data = frame
            .split(/\r?\n/)
            .find((line) => line.startsWith('data:'))
            ?.slice(5)
            .trim()
          if (!data) continue

          const message = JSON.parse(data) as ServerEvent
          if (message.type === 'progress') {
            appendProgress(chatId, turnId, message)
          } else if (message.type === 'complete') {
            setChats((current) =>
              updateTurn(current, chatId, turnId, (savedTurn) => ({
                ...savedTurn,
                results: message.result,
                error: undefined,
              })),
            )
            completed = true
          } else {
            if (message.stage) {
              setActiveRun((current) => {
                if (!current || current.chatId !== chatId || current.turnId !== turnId) return current
                return { ...current, stages: { ...current.stages, [message.stage!]: 'error' } }
              })
            }
            throw new Error(message.message)
          }
        }

        if (done) break
      }

      if (!completed) throw new Error('The research stream ended before the report was returned.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'An unexpected error occurred.'
      setChats((current) =>
        updateTurn(current, chatId, turnId, (savedTurn) => ({ ...savedTurn, error: message })),
      )
    } finally {
      setActiveRun((current) =>
        current?.chatId === chatId && current.turnId === turnId ? null : current,
      )
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  const isBusy = activeRun !== null

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <div className="brand-mark"><FlaskConical size={19} /></div>
          <span>fieldnotes<span className="brand-period">.</span></span>
        </a>

        <Button className="new-chat-button" onClick={startNewChat}>
          <Plus size={16} />
          New chat
          <span className="new-chat-shortcut">⌘ K</span>
        </Button>

        <div className="sidebar-section-label">YOUR WORKSPACE</div>
        <button className="sidebar-link sidebar-link-active" type="button">
          <Search size={16} />
          Research studio
        </button>

        <div className="history-heading">
          <span>Recent chats</span>
          <Clock3 size={14} />
        </div>
        <nav className="chat-list" aria-label="Recent research chats">
          {chats.map((chat) => (
            <button
              className={`chat-link ${chat.id === activeChatId ? 'chat-link-active' : ''}`}
              key={chat.id}
              type="button"
              onClick={() => setActiveChatId(chat.id)}
              title={chat.title}
            >
              <span className="chat-link-dot" />
              <span>{chat.title}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="engine-card">
            <div className="engine-icon"><Sparkles size={15} /></div>
            <div>
              <div className="engine-title">Research engine</div>
              <div className="engine-status"><span /> Gemini + Tavily</div>
            </div>
          </div>
          <div className="sidebar-footer">A quiet place for curious minds.</div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <span className="breadcrumb-current">Research studio</span>
          </div>
          <div className="topbar-right">
            <Badge variant="outline" className="private-badge">
              <span className="private-dot" /> Private workspace
            </Badge>
            <div className="user-avatar" aria-label="Research workspace">F</div>
          </div>
        </header>

        <div className="workspace-content">
          {activeChat.turns.length === 0 ? (
            <section className="welcome">
              <div className="welcome-kicker"><span /> YOUR RESEARCH DESK</div>
              <h1>Good research starts<br />with a <span>good question.</span></h1>
              <p className="welcome-description">
                Explore a topic, follow the sources, and turn what you find into a clear, thoughtful brief.
              </p>
              <div className="composer-wrap">
                <form className="composer" onSubmit={(event) => void submitResearch(event)}>
                  <label className="composer-label" htmlFor="research-question">
                    What would you like to understand?
                  </label>
                  <Textarea
                    id="research-question"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder="e.g. How are AI agents changing scientific research?"
                    className="composer-textarea"
                    maxLength={300}
                    disabled={isBusy}
                    required
                  />
                  <div className="composer-footer">
                    <span className="composer-hint"><Sparkles size={14} /> Search, read, synthesize, review</span>
                    <Button className="submit-button" type="submit" disabled={!query.trim() || isBusy}>
                      {isBusy ? <LoaderCircle className="stage-spinner" size={16} /> : <>Start research <ArrowUp size={16} /></>}
                    </Button>
                  </div>
                </form>
              </div>
              <div className="suggestion-row">
                <span>Try asking</span>
                {[
                  'The latest breakthroughs in battery storage',
                  'How do AI agents use tools?',
                  'Evidence for ocean-based carbon removal',
                ].map((suggestion) => (
                  <button
                    className="suggestion-chip"
                    key={suggestion}
                    type="button"
                    onClick={() => setQuery(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="conversation">
              <div className="conversation-heading">
                <div>
                  <div className="welcome-kicker"><span /> RESEARCH THREAD</div>
                  <h1>{activeChat.title}</h1>
                  <p>Ask a follow-up to build on what you’ve already found.</p>
                </div>
                <Button variant="outline" className="thread-new-button" onClick={startNewChat}>
                  <Plus size={15} /> New chat
                </Button>
              </div>

              {activeChat.turns.map((turn) => (
                <ResearchOutput
                  key={turn.id}
                  turn={turn}
                />
              ))}

              {activeChat.turns.every((turn) => turn.results || turn.error) && (
                <div className="continue-note">
                  <CheckCircle2 size={16} />
                  <span>Continue this chat with a follow-up. Your previous findings will stay in context.</span>
                </div>
              )}

              <div className="composer-wrap followup-composer-wrap">
                {activeRun?.chatId === activeChat.id && (
                  <StageProgress stages={activeRun.stages} />
                )}
                <form className="composer followup-composer" onSubmit={(event) => void submitResearch(event)}>
                  <label className="composer-label" htmlFor="follow-up-question">Continue the research</label>
                  <Textarea
                    id="follow-up-question"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder="Ask a follow-up or explore a related angle..."
                    className="composer-textarea followup-textarea"
                    maxLength={300}
                    disabled={isBusy}
                    required
                  />
                  <div className="composer-footer">
                    <span className="composer-hint"><Sparkles size={14} /> Context from this chat is included</span>
                    <Button className="submit-button" type="submit" disabled={!query.trim() || isBusy}>
                      {isBusy ? <LoaderCircle className="stage-spinner" size={16} /> : <>Continue <ArrowUp size={16} /></>}
                    </Button>
                  </div>
                </form>
              </div>
            </section>
          )}
        </div>

        <footer className="main-footer">
          <span>Thoughtful research, one question at a time.</span>
          <span><span className="footer-status-dot" /> Your work is saved in this browser</span>
        </footer>
      </main>
    </div>
  )
}

export default App
