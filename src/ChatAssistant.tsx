import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { Link } from 'react-router-dom';
import { chatFailures, chatRequestSchema, chatResponseSchema, type ChatMessage, type ChatRequest } from '../shared/contracts.js';
import { api, ApiProblem } from './http.js';
import { accountIdentity, MonogramAvatar, useAuth } from './accounts.js';

const welcome = "Hi! I'm your SpaceBook AI Assistant. I can help you find spaces, compare prices and answer booking-related questions.";
const initialMessages: ChatMessage[] = [{ role: 'assistant', content: welcome }];

function failureMessage(error: unknown): string {
  if (error instanceof ApiProblem) {
    if (error.status === 0) return 'The app server could not be reached or the request timed out. Check your connection and try again.';
    const failures = Object.values(chatFailures);
    const failure = failures.find(failure => failure.status === error.status && failure.code === error.code)
      ?? failures.find(failure => failure.status === error.status);
    if (failure) return failure.message;
  }
  return 'The assistant is temporarily unavailable. Please try again.';
}

// Only public application destinations can become clickable links. Raw HTML is disabled.
function safeLink(url: string): string {
  return url === '/spaces' || url === '/my-bookings' || /^\/spaces\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(url) ? url : '';
}

export function ChatAssistant() {
  const { user } = useAuth();
  const { shortName, initial } = accountIdentity(user?.fullName || '');
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [failedRequest, setFailedRequest] = useState<ChatRequest | null>(null);
  const active = useRef(true);
  const end = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'nearest' }); }, [open, messages, loading, error]);
  useEffect(() => { if (open) (composer.current?.disabled ? closeButton.current : composer.current)?.focus({ preventScroll: true }); }, [open]);

  function close() {
    setOpen(false);
    launcher.current?.focus();
  }

  async function request(payload: ChatRequest) {
    setLoading(true); setError('');
    try {
      const response = chatResponseSchema.parse(await api('/api/chat', {
        method: 'POST', body: JSON.stringify(payload)
      }, 35000));
      if (active.current) {
        setMessages(previous => [...previous, { role: 'assistant', content: response.answer }]);
        setFailedRequest(null);
      }
    } catch (error) {
      if (active.current) {
        setError(failureMessage(error));
        setFailedRequest(payload);
      }
    } finally { if (active.current) setLoading(false); }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading || failedRequest) return;
    const history = messages.slice(1).slice(-10);
    // Stay below the existing body limit, including multi-byte characters and JSON escaping.
    while (history.length && new TextEncoder().encode(JSON.stringify({ message: input, history })).length > 19000) history.shift();
    const parsed = chatRequestSchema.safeParse({ message: input, history });
    if (!parsed.success) { setError('Enter a message of 1–300 characters.'); return; }
    setMessages(previous => [...previous, { role: 'user', content: parsed.data.message }]);
    setInput('');
    void request(parsed.data);
  }

  function clear() {
    setMessages(initialMessages); setInput(''); setError(''); setFailedRequest(null);
  }

  return <aside className="chat-widget" aria-label="SpaceBook AI Assistant">
    <section id="chat-panel" className={`chat-panel${open ? ' is-open' : ''}`} aria-labelledby="chat-title chat-subtitle" aria-hidden={!open} inert={!open} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    }}>
      <header className="chat-header">
        <span className="chat-brand-avatar" aria-hidden="true">S</span>
        <div className="chat-brand"><h2 id="chat-title">SpaceBook</h2><p id="chat-subtitle">AI assistant</p></div>
        <button type="button" className="chat-icon-button" aria-label="Reset conversation" title="Reset conversation" disabled={loading} onClick={clear}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10a9 9 0 1 1 2.6 8.4M3 4v6h6"/></svg>
        </button>
        <button ref={closeButton} type="button" className="chat-icon-button" aria-label="Close assistant" title="Close assistant" onClick={close}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
        </button>
      </header>
      <div className="chat-messages" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions">
        {messages.map((message, index) => <div key={index} className={`chat-message chat-${message.role}`}>
          <span className="chat-message-avatar" aria-hidden="true">
            {message.role === 'assistant' ? <span className="chat-brand-avatar">S</span> : user ? <MonogramAvatar initial={initial}/> :
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg>}
          </span>
          <div className="chat-message-content">
            <bdi className="chat-sender">{message.role === 'assistant' ? 'SpaceBook' : user ? shortName : 'You'}</bdi>
            <div className="chat-bubble">
              {message.role === 'assistant' ? <Markdown skipHtml allowedElements={['p', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'br']} unwrapDisallowed urlTransform={safeLink}
                components={{ a: ({ href, children }) => href ? <Link to={href}>{children}</Link> : <span>{children}</span> }}>{message.content}</Markdown> : message.content}
            </div>
          </div>
        </div>)}
        {loading && <p role="status" className="chat-loading"><span className="spinner" aria-hidden="true"/> Thinking…</p>}
        {error && <div className="chat-error" role="alert">{error} {failedRequest && <button className="text-button" type="button" disabled={loading} onClick={() => void request(failedRequest)}>Retry</button>}</div>}
        <div ref={end}/>
      </div>
      <footer className="chat-composer">
        <form className="chat-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="chat-input">Message the assistant</label>
          <input ref={composer} id="chat-input" value={input} onChange={event => setInput(event.target.value)} maxLength={300} placeholder="Write a message..." disabled={loading || !!failedRequest}/>
          <button className="primary-btn" type="submit" aria-label="Send" disabled={loading || !!failedRequest || !input.trim()}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 3.5 21 12 3 20.5 6.5 12 3 3.5Z" />
              <path d="M6.5 12H21" />
            </svg>
          </button>
        </form>
        <p className="chat-disclaimer">AI-generated answers may contain mistakes.</p>
      </footer>
    </section>
    <button ref={launcher} className="primary-btn chat-toggle" type="button" aria-label={open ? 'Hide assistant' : 'Chat with assistant'} title={open ? 'Hide assistant' : 'Chat with assistant'} aria-expanded={open} aria-controls={open ? 'chat-panel' : undefined} onClick={() => setOpen(value => !value)}>
      <span className="chat-visual" aria-hidden="true">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false">
          <path d="M20.8 11.5c0 4.7-3.8 8.1-9 8.1-1.4 0-2.7-.2-3.9-.7L2.8 21l1.1-4.1c-1.5-1.2-2.4-3.1-2.4-5.3 0-4.7 4.1-8.2 9.4-8.2s9.9 3.5 9.9 8.1Z"/>
          <path d="M7.5 10h9M7.5 13.5h6"/>
        </svg>
      </span>
    </button>
  </aside>;
}
