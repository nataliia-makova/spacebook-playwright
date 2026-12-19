import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { Link } from 'react-router-dom';
import { chatFailures, chatRequestSchema, chatResponseSchema, type ChatMessage, type ChatRequest } from '../shared/contracts.js';
import { api, ApiProblem } from './http.js';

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
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [failedRequest, setFailedRequest] = useState<ChatRequest | null>(null);
  const active = useRef(true);
  const end = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'nearest' }); }, [open, messages, loading, error]);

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
    <section id="chat-panel" className={`chat-panel${open ? ' is-open' : ''}`} aria-labelledby="chat-title" aria-hidden={!open} inert={!open}>
      <header className="chat-header"><h2 id="chat-title">SpaceBook AI Assistant</h2>
        <button type="button" className="text-button chat-clear" disabled={loading} onClick={clear}>Clear conversation</button>
        <button type="button" className="text-button chat-close" aria-label="Close assistant" title="Close assistant" onClick={() => { setOpen(false); launcher.current?.focus(); }}><span aria-hidden="true">×</span></button>
      </header>
      <div className="chat-messages" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions">
        {messages.map((message, index) => <div key={index} className={`chat-message chat-${message.role}`}>
          <span className="sr-only">{message.role === 'user' ? 'You' : 'Assistant'}: </span>
          {message.role === 'assistant' ? <Markdown skipHtml allowedElements={['p', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'br']} unwrapDisallowed urlTransform={safeLink}
            components={{ a: ({ href, children }) => href ? <Link to={href}>{children}</Link> : <span>{children}</span> }}>{message.content}</Markdown> : message.content}
        </div>)}
        {loading && <p role="status" className="chat-loading"><span className="spinner" aria-hidden="true"/> Thinking…</p>}
        <div ref={end}/>
      </div>
      {error && <div className="chat-error" role="alert">{error} {failedRequest && <button className="text-button" type="button" disabled={loading} onClick={() => void request(failedRequest)}>Retry</button>}</div>}
      <form className="chat-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="chat-input">Message the assistant</label>
        <input id="chat-input" value={input} onChange={event => setInput(event.target.value)} maxLength={300} placeholder="Ask about spaces or bookings..." disabled={loading || !!failedRequest}/>
        <button className="primary-btn" type="submit" aria-label="Send" disabled={loading || !!failedRequest || !input.trim()}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3.5 21 12 3 20.5 6.5 12 3 3.5Z" />
            <path d="M6.5 12H21" />
          </svg>
        </button>
      </form>
      <p className="chat-disclaimer">AI-generated answers may contain mistakes.</p>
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
