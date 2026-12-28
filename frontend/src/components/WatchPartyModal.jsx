import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Loader2, Minus, Plus, Send, Clapperboard, User } from 'lucide-react';
import { socialAPI, animeAPI } from '../services/api';
import AnimeCover from './AnimeCover';
import useModal from '../hooks/useModal';
import { isDesktop } from '../hooks/useAutoFocusDesktop';
import { useI18n } from '../i18n';

const POLL_MS = 4000;
const POSITION_STEP = 5;

const WatchPartyModal = ({ friend, partyId, onClose }) => {
  const { t, formatTime } = useI18n();
  const friendId = friend ? (friend.user_id || friend.id) : null;
  const [party, setParty] = useState(null);
  const [messages, setMessages] = useState([]);
  const [animes, setAnimes] = useState([]);
  const [animesLoading, setAnimesLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const listRef = useRef(null);
  const containerRef = useModal(onClose);
  const inputRef = useRef(null);

  useEffect(() => {
    if (party?.status === 'active' && isDesktop() && inputRef.current) {
      inputRef.current.focus();
    }
  }, [party?.status]);

  // Cargar la lista de animes para elegir con qué empezar (cuando se invita).
  useEffect(() => {
    if (partyId || !friendId) return undefined;
    let cancelled = false;
    setAnimesLoading(true);
    animeAPI.getAll()
      .then((data) => { if (!cancelled) setAnimes(Array.isArray(data) ? data : []); })
      .catch((err) => { if (!cancelled) setError(err.message || 'No se pudieron cargar tus animes'); })
      .finally(() => { if (!cancelled) setAnimesLoading(false); });
    return () => { cancelled = true; };
  }, [partyId, friendId]);

  // Obtener la sesión cuando venimos de un enlace/notificación.
  useEffect(() => {
    if (!partyId || party) return undefined;
    let cancelled = false;
    setBusy(true);
    socialAPI.getWatchParty(partyId)
      .then((data) => { if (!cancelled) setParty(data); })
      .catch((err) => { if (!cancelled) setError(err.message || t('watchParty.notFound')); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [partyId, party, t]);

  const poll = useCallback(async () => {
    if (!party) return;
    try {
      const [partyData, messagesData] = await Promise.all([
        socialAPI.getWatchParty(party.id),
        socialAPI.getWatchPartyMessages(party.id)
      ]);
      setParty(partyData);
      setMessages(messagesData.messages || []);
    } catch (err) {
      setError(err.message || t('watchParty.updateError'));
    }
  }, [party, t]);

  useEffect(() => {
    if (!party) return undefined;
    poll();
    const timer = window.setInterval(poll, POLL_MS);
    return () => window.clearInterval(timer);
  }, [party?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const handleCreate = async (animeId) => {
    setBusy(true);
    setError('');
    try {
      const created = await socialAPI.createWatchParty(friendId, animeId);
      setParty(created);
    } catch (err) {
      setError(err.message || t('watchParty.startError'));
    } finally {
      setBusy(false);
    }
  };

  const handleStep = async (changes) => {
    if (!party || busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = await socialAPI.updateWatchParty(party.id, changes);
      setParty(updated);
    } catch (err) {
      setError(err.message || t('watchParty.updateError'));
    } finally {
      setBusy(false);
    }
  };

  const handleEnd = async () => {
    if (!party) {
      onClose();
      return;
    }
    if (!window.confirm(t('watchParty.confirmEnd'))) return;
    try {
      await socialAPI.leaveWatchParty(party.id);
    } catch (err) {
      // Si ya no existe, cerramos igual.
    }
    onClose();
  };

  const handleSend = async (event) => {
    event.preventDefault();
    const content = text.trim();
    if (!content || !party) return;

    setText('');
    const optimistic = {
      id: `tmp-${Date.now()}`,
      content,
      mine: true,
      pending: true,
      created_at: new Date().toISOString()
    };
    setMessages((previous) => [...previous, optimistic]);
    try {
      const saved = await socialAPI.sendWatchPartyMessage(party.id, content);
      setMessages((previous) => previous.map((message) => (
        message.id === optimistic.id ? saved : message
      )));
    } catch (err) {
      setMessages((previous) => previous.filter((message) => message.id !== optimistic.id));
      setError(err.message || t('chat.sendError'));
      setText(content);
    }
  };

  return (
    <div className="social-overlay" onClick={onClose}>
      <div
        className="watch-party-modal"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('watchParty.title')}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <span className="social-head-title"><Clapperboard size={18} /> {t('watchParty.title')}</span>
          <button type="button" className="anime-details-close" onClick={handleEnd} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <div className="watch-party-body">
          {error && <div className="anime-details-error" role="alert">{error}</div>}

          {!party ? (
            busy ? (
              <div className="anime-details-loading"><Loader2 size={18} className="spin" /> {t('watchParty.starting')}</div>
            ) : (
              <>
                <p className="watch-party-hint">
                  {t('watchParty.chooseAnime', { username: friend?.username })}
                </p>
                {animesLoading ? (
                  <div className="anime-details-loading"><Loader2 size={18} className="spin" /> {t('watchParty.loadingAnimes')}</div>
                ) : animes.length === 0 ? (
                  <p className="anime-details-empty">{t('watchParty.noAnimes')}</p>
                ) : (
                  <ul className="watch-party-animes">
                    {animes.map((anime) => (
                      <li key={anime.id}>
                        <button type="button" className="watch-party-anime" onClick={() => handleCreate(anime.id)}>
                          {anime.imagen_url ? (
                            <AnimeCover src={anime.imagen_url} alt="" fallbackText="" />
                          ) : (
                            <span className="watch-party-anime-fallback"><Clapperboard size={18} /></span>
                          )}
                          <span>{anime.nombre}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )
          ) : (
            <>
              <div className="watch-party-room">
                <div className="watch-party-cover">
                  {party.anime?.imagen_url ? (
                    <AnimeCover src={party.anime.imagen_url} alt="" fallbackText="" />
                  ) : (
                    <span className="watch-party-cover-fallback"><Clapperboard size={24} /></span>
                  )}
                </div>
                <div className="watch-party-info">
                  <h3 className="watch-party-title">{party.anime?.nombre}</h3>
                  <div className="watch-party-participants">
                    {party.participants.map((participant) => (
                      <span key={participant.id} className="watch-party-participant">
                        {participant.avatar_url
                          ? <img src={participant.avatar_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                          : <User size={13} />}
                        {participant.username}
                      </span>
                    ))}
                  </div>

                  {party.status === 'ended' ? (
                    <div className="watch-party-ended">{t('watchParty.ended')}</div>
                  ) : (
                    <div className="watch-party-controls">
                      <div className="watch-party-control">
                        <span>{t('watchParty.episode')}</span>
                        <div className="watch-party-stepper">
                          <button type="button" onClick={() => handleStep({ episode: Math.max(1, party.episode - 1) })} disabled={busy || party.episode <= 1} aria-label={t('watchParty.prevEpisode')}><Minus size={14} /></button>
                          <strong>{party.episode}</strong>
                          <button type="button" onClick={() => handleStep({ episode: party.episode + 1 })} disabled={busy} aria-label={t('watchParty.nextEpisode')}><Plus size={14} /></button>
                        </div>
                      </div>
                      <div className="watch-party-control">
                        <span>{t('watchParty.minute')}</span>
                        <div className="watch-party-stepper">
                          <button type="button" onClick={() => handleStep({ position: Math.max(0, party.position - POSITION_STEP) })} disabled={busy || party.position <= 0} aria-label={t('watchParty.back')}><Minus size={14} /></button>
                          <strong>{party.position}′</strong>
                          <button type="button" onClick={() => handleStep({ position: party.position + POSITION_STEP })} disabled={busy} aria-label={t('watchParty.forward')}><Plus size={14} /></button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="direct-chat-messages watch-party-chat" ref={listRef}>
                {messages.length === 0 ? (
                  <p className="anime-details-empty">{t('watchParty.comment')}</p>
                ) : (
                  messages.map((message) => (
                    <div key={message.id} className={`direct-chat-bubble ${message.mine ? 'is-mine' : ''}`}>
                      {!message.mine && <div className="direct-chat-author">{message.username}</div>}
                      <div className="direct-chat-text">{message.content}</div>
                      <div className="direct-chat-time">{message.pending ? 'Enviando…' : formatTime(message.created_at)}</div>
                    </div>
                  ))
                )}
              </div>

              {party.status === 'active' && (
                <form className="direct-chat-form" onSubmit={handleSend}>
                  <input
                    ref={inputRef}
                    type="text"
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    className="anime-details-input"
                    placeholder={t('watchParty.messagePlaceholder')}
                    aria-label={t('watchParty.messageAria')}
                    maxLength={500}
                  />
                  <button type="submit" className="btn-details-primary" disabled={!text.trim()} aria-label={t('chat.sendLabel')}>
                    <Send size={15} />
                  </button>
                </form>
              )}

              <button type="button" className="btn-details-secondary watch-party-end" onClick={handleEnd}>
                {t('watchParty.endSession')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default WatchPartyModal;
