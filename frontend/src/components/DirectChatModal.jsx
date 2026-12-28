import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Send, Loader2, User } from 'lucide-react';
import { socialAPI } from '../services/api';
import useModal from '../hooks/useModal';
import useAutoFocusDesktop from '../hooks/useAutoFocusDesktop';
import { useI18n } from '../i18n';

const POLL_MS = 5000;

const DirectChatModal = ({ friend, onClose, onOpenProfile }) => {
  const { t, formatTime } = useI18n();
  const friendId = friend.user_id || friend.id;
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);
  const containerRef = useModal(onClose);
  const inputRef = useAutoFocusDesktop();

  const load = useCallback(async () => {
    try {
      const data = await socialAPI.getDirectMessages(friendId, { limit: 50 });
      const incoming = data.messages || [];
      setMessages((previous) => {
        const map = new Map(incoming.map((message) => [message.id, message]));
        previous
          .filter((message) => message.pending && !map.has(message.id))
          .forEach((message) => map.set(message.id, message));
        return Array.from(map.values()).sort((a, b) => {
          const aId = typeof a.id === 'number' ? a.id : Number.MAX_SAFE_INTEGER;
          const bId = typeof b.id === 'number' ? b.id : Number.MAX_SAFE_INTEGER;
          return aId - bId;
        });
      });
    } catch (err) {
      setError(err.message || t('chat.loadError'));
    }
  }, [friendId, t]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    load().finally(() => {
      if (!cancelled) setLoading(false);
    });
    const timer = window.setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (event) => {
    event.preventDefault();
    const content = text.trim();
    if (!content || sending) return;

    setError('');
    setText('');
    const optimistic = {
      id: `tmp-${Date.now()}`,
      content,
      mine: true,
      pending: true,
      created_at: new Date().toISOString()
    };
    setMessages((previous) => [...previous, optimistic]);
    setSending(true);
    try {
      const saved = await socialAPI.sendDirectMessage(friendId, content);
      setMessages((previous) => previous.map((message) => (
        message.id === optimistic.id ? saved : message
      )));
    } catch (err) {
      setMessages((previous) => previous.filter((message) => message.id !== optimistic.id));
      setError(err.message || t('chat.sendError'));
      setText(content);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="social-overlay" onClick={onClose}>
      <div
        className="direct-chat-modal"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('chat.aria', { username: friend.username })}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <button
            type="button"
            className="social-head-title direct-chat-title-btn"
            title={t('profile.viewProfile')}
            onClick={() => { if (onOpenProfile) onOpenProfile(friend.username); }}
          >
            <span className="social-avatar">
              {friend.avatar_url
                ? <img src={friend.avatar_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                : <User size={16} />}
            </span>
            {friend.username}
          </button>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <div className="direct-chat-messages" ref={listRef}>
          {loading && messages.length === 0 ? (
            <div className="anime-details-loading">
              <Loader2 size={18} className="spin" /> {t('common.loading')}
            </div>
          ) : messages.length === 0 ? (
            <p className="anime-details-empty">{t('chat.empty')}</p>
          ) : (
            messages.map((message) => (
              <div key={message.id} className={`direct-chat-bubble ${message.mine ? 'is-mine' : ''}`}>
                <div className="direct-chat-text">{message.content}</div>
                <div className="direct-chat-time">{message.pending ? t('chat.sending') : formatTime(message.created_at)}</div>
              </div>
            ))
          )}
        </div>

        {error && <div className="anime-details-error" role="alert">{error}</div>}

        <form className="direct-chat-form" onSubmit={handleSend}>
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="anime-details-input"
            placeholder={t('chat.placeholder')}
            aria-label={t('chat.messageLabel')}
            maxLength={1000}
          />
          <button type="submit" className="btn-details-primary" disabled={sending || !text.trim()} aria-label={t('chat.sendLabel')}>
            <Send size={15} />
          </button>
        </form>
      </div>
    </div>
  );
};

export default DirectChatModal;
