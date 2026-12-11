import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowRight, ArrowUp, BookOpen, ChevronDown, Cpu, FileText, MessageSquareText, ShieldCheck, Sparkles, SquarePen } from 'lucide-react';

const suggestions = [
  { title: 'Understanding KOA', question: 'What causes knee osteoarthritis?', icon: BookOpen },
  { title: 'Joint degeneration', question: 'How does cartilage deteriorate?', icon: Activity },
  { title: 'Risk factors', question: 'What influences KOA progression?', icon: ShieldCheck },
  { title: 'Machine learning', question: 'How is AI used in KOA research?', icon: Cpu },
];

function normalizePassage(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function validDocumentUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : '';
  } catch {
    return '';
  }
}

function groupSources(sources = []) {
  const groups = new Map();
  sources.forEach((source, sourceIndex) => {
    const key = source.document_id || source.file_name || source.title || source.chunk_id || `source-${sourceIndex}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, title: source.title, authors: source.authors, year: source.year, fileName: source.file_name, pages: new Set(), passages: [], passageKeys: new Map(), documentUrl: '' };
      groups.set(key, group);
    }
    if (source.page_number !== undefined && source.page_number !== null) group.pages.add(source.page_number);
    if (!group.documentUrl) group.documentUrl = validDocumentUrl(source.document_url || source.documentUrl || source.url || source.source_url);
    const passageKey = normalizePassage(source.excerpt);
    if (!passageKey) return;
    const existing = group.passageKeys.get(passageKey);
    if (existing) {
      if (source.chunk_id && !existing.chunkIds.includes(source.chunk_id)) existing.chunkIds.push(source.chunk_id);
      return;
    }
    const passage = { excerpt: source.excerpt, pageNumber: source.page_number, chunkIds: source.chunk_id ? [source.chunk_id] : [] };
    group.passageKeys.set(passageKey, passage);
    group.passages.push(passage);
  });
  return [...groups.values()].map((group) => ({
    ...group,
    pages: [...group.pages].sort((a, b) => Number(a) - Number(b)),
  }));
}

function renderInlineMarkdown(value) {
  const parts = String(value).split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`)/g);
  return parts.map((part, index) => {
    if (/^\*\*[^*]+\*\*$/.test(part) || /^__[^_]+__$/.test(part)) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (/^`[^`]+`$/.test(part)) return <code key={index}>{part.slice(1, -1)}</code>;
    return <span key={index}>{part}</span>;
  });
}

function tableCells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function isTableDivider(line) {
  return tableCells(line).every((cell) => /^:?-{3,}:?$/.test(cell));
}

function AssistantMarkdown({ content }) {
  const lines = String(content || '').split(/\r?\n/);
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const Tag = heading[1].length === 1 ? 'h2' : 'h3';
      blocks.push(<Tag key={`heading-${index}`}>{renderInlineMarkdown(heading[2])}</Tag>);
      index += 1;
      continue;
    }

    const listMatch = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    if (listMatch) {
      const ordered = /^\d+\./.test(line);
      const items = [];
      while (index < lines.length) {
        const item = lines[index].trim().match(/^(?:[-*]|\d+\.)\s+(.+)$/);
        if (!item || (/^\d+\./.test(lines[index].trim()) !== ordered)) break;
        items.push(item[1]);
        index += 1;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={`list-${index}`}>
        {items.map((item, itemIndex) => <li key={itemIndex}>{renderInlineMarkdown(item)}</li>)}
      </List>);
      continue;
    }

    if (line.includes('|') && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      const headers = tableCells(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].trim().includes('|')) {
        rows.push(tableCells(lines[index]));
        index += 1;
      }
      blocks.push(<div className="assistant-table-wrap" key={`table-${index}`}>
        <table>
          <thead><tr>{headers.map((header, headerIndex) => <th key={headerIndex}>{renderInlineMarkdown(header)}</th>)}</tr></thead>
          <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{headers.map((_, cellIndex) => <td key={cellIndex}>{renderInlineMarkdown(row[cellIndex] || '')}</td>)}</tr>)}</tbody>
        </table>
      </div>);
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (index < lines.length) {
      const next = lines[index].trim();
      if (!next || /^(#{1,3})\s+/.test(next) || /^(?:[-*]|\d+\.)\s+/.test(next)) break;
      paragraph.push(next);
      index += 1;
    }
    blocks.push(<p key={`paragraph-${index}`}>{renderInlineMarkdown(paragraph.join(' '))}</p>);
  }

  return <div className="assistant-markdown">{blocks}</div>;
}

export default function AssistantExperience() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const threadRef = useRef(null);
  const composerRef = useRef(null);
  const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

  useEffect(() => {
    const element = composerRef.current;
    if (!element) return;
    element.style.height = '0px';
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [input]);

  useEffect(() => {
    const element = threadRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [messages, loading, error]);

  const send = async (text = input) => {
    const message = text.trim();
    if (!message || loading) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setInput('');
    setError('');
    setMessages((current) => [...current, { role: 'user', content: message }]);
    setLoading(true);

    try {
      const response = await fetch(`${api}/api/assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || `Assistant request failed (${response.status})`);
      setMessages((current) => [...current, {
        role: 'assistant',
        content: data.answer || 'The indexed KOA research documents do not provide sufficient information to answer that question.',
        sources: data.sources || [],
        has_sufficient_context: data.has_sufficient_context,
      }]);
    } catch (requestError) {
      setError(requestError.message);
      setMessages((current) => current[current.length - 1]?.role === 'user' ? current.slice(0, -1) : current);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  const newChat = () => {
    setMessages([]);
    setInput('');
    setError('');
    composerRef.current?.focus();
  };

  return <section className="assistant-page">
    <div className="assistant-shell">
      <header className="assistant-chat-header">
        <div className="assistant-brand">
          <span className="assistant-header-logo"><Sparkles size={22}/></span>
          <div className="assistant-brand-copy">
            <strong>KOA Research Assistant</strong>
            <span>Literature-grounded AI</span>
          </div>
        </div>
        <button type="button" className="assistant-new-chat" onClick={newChat} aria-label="Start a new chat" title="Start a new chat"><SquarePen size={18}/></button>
      </header>

      <div className={`assistant-thread ${messages.length === 0 ? 'is-empty' : ''}`} ref={threadRef}>
        {messages.length === 0 && <div className="assistant-welcome">
          <div className="assistant-welcome-icon"><MessageSquareText size={26}/></div>
          <div className="assistant-welcome-eyebrow">KOA RESEARCH ASSISTANT</div>
          <h1>What would you like to explore?</h1>
          <p>Explore knee osteoarthritis through scientific literature.</p>
          <div className="assistant-suggestions">
            {suggestions.map(({ title, question, icon: Icon }) => <button type="button" className="assistant-suggestion" key={title} onClick={() => send(question)}>
              <span className="assistant-suggestion-icon"><Icon size={18}/></span>
              <span className="assistant-suggestion-copy"><strong>{title}</strong><span>{question}</span></span>
              <ArrowRight className="assistant-suggestion-arrow" size={16}/>
            </button>)}
          </div>
        </div>}

        {messages.length > 0 && <div className="assistant-messages">
          {messages.map((message, index) => <article className={`assistant-message ${message.role === 'user' ? 'is-user' : 'is-assistant'}`} key={`${message.role}-${index}`}>
            {message.role === 'user' ? <p>{message.content}</p> : <AssistantMarkdown content={message.content}/>} 
            {message.role === 'assistant' && message.sources?.length > 0 && (() => {
              const papers = groupSources(message.sources);
              const passageCount = papers.reduce((total, paper) => total + paper.passages.length, 0);
              return <div className="assistant-sources">
                <div className="assistant-sources-heading"><span className="assistant-sources-label">Research Sources</span><span className="assistant-sources-count">{papers.length} {papers.length === 1 ? 'paper' : 'papers'} · {passageCount} {passageCount === 1 ? 'passage' : 'passages'}</span></div>
                <div className="assistant-source-list">
                  {papers.map((paper) => <details className="assistant-source" key={paper.key}>
                    <summary>
                      <FileText className="assistant-source-icon" size={16}/>
                      <span className="assistant-source-main"><span className="assistant-source-title">{paper.title}</span></span>
                      <span className="assistant-source-toggle">View relevant passages <ChevronDown className="assistant-source-chevron" size={16}/></span>
                    </summary>
                    <div className="assistant-source-detail">
                      <p className="assistant-source-citation">{paper.authors}{paper.year ? ` · ${paper.year}` : ''}{paper.fileName ? ` · ${paper.fileName}` : ''}</p>
                      <div className="assistant-passage-list">
                        {paper.passages.map((passage, passageIndex) => <article className="assistant-passage" key={passage.chunkIds[0] || `${paper.key}-passage-${passageIndex}`}>
                          <div className="assistant-passage-page">Page {passage.pageNumber ?? 'not provided'}</div>
                          <p>{passage.excerpt}</p>
                        </article>)}
                      </div>
                      {paper.documentUrl && <a className="assistant-open-paper" href={paper.documentUrl} target="_blank" rel="noreferrer">Open paper <ArrowRight size={14}/></a>}
                    </div>
                  </details>)}
                </div>
              </div>;
            })()}
          </article>)}
        </div>}

        {loading && <div className="assistant-loading" role="status"><span className="assistant-loading-dots"><i/><i/><i/></span>Searching research literature...</div>}
        {error && <div className="assistant-error" role="alert">{error}</div>}
      </div>

      <form className="assistant-composer-form" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <div className="assistant-composer">
          <textarea ref={composerRef} rows="1" value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={handleKeyDown} placeholder="Ask anything about KOA research..." aria-label="Ask anything about KOA research" />
          <button type="submit" className="assistant-send" disabled={loading || !input.trim()} aria-label="Send question" title="Send question"><ArrowUp size={17}/></button>
        </div>
        <div className="assistant-composer-meta"><span>For research and education. Not medical advice.</span><span className="assistant-key-hint">Enter to send · Shift+Enter for a new line</span></div>
      </form>
    </div>
  </section>;
}
