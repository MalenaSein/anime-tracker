import React, { useEffect, useRef, useState } from 'react';
import {
  X, Users, UserPlus, Check, Search, Trash2, Loader2, User, MessageCircle, Clapperboard
} from 'lucide-react';
import { socialAPI } from '../services/api';
import PublicProfileModal from './PublicProfileModal';
import DirectChatModal from './DirectChatModal';
import WatchPartyModal from './WatchPartyModal';

const EMPTY_FRIENDS = { friends: [], incoming: [], outgoing: [], friendsCount: 0 };

const Avatar = ({ url, alt }) => (
  <span className="social-avatar">
    {url ? (
      <img
        src={url}
        alt={alt}
        onError={(event) => { event.currentTarget.style.display = 'none'; }}
      />
    ) : (
      <User size={16} />
    )}
  </span>
);

const SocialModal = ({ show, onClose, onOpenClubs }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [friendsData, setFriendsData] = useState(EMPTY_FRIENDS);
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [threads, setThreads] = useState([]);
  const [parties, setParties] = useState([]);
  const [chatFriend, setChatFriend] = useState(null);
  const [inviteFriend, setInviteFriend] = useState(null);
  const [openPartyId, setOpenPartyId] = useState(null);
  const [activeTab, setActiveTab] = useState('amigos');
  const flashTimerRef = useRef(null);

  useEffect(() => () => window.clearTimeout(flashTimerRef.current), []);

  const flash = (text) => {
    setMessage(text);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setMessage(''), 3000);
  };

  const refreshFriends = async () => {
    const data = await socialAPI.getFriends();
    setFriendsData(data);
  };

  useEffect(() => {
    if (!show) return undefined;
    setError('');
    setMessage('');
    setUserResults([]);
    setUserQuery('');

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [friends, threadsData, partiesData] = await Promise.all([
          socialAPI.getFriends(),
          socialAPI.getDirectThreads().catch(() => ({ threads: [] })),
          socialAPI.getWatchParties().catch(() => ({ parties: [] }))
        ]);
        if (cancelled) return;
        setFriendsData(friends);
        setThreads(threadsData.threads || []);
        setParties(partiesData.parties || []);
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudo cargar la comunidad');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [show]);

  useEffect(() => {
    if (!show) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [show, onClose]);

  if (!show) return null;

  const handleSearchUsers = async (event) => {
    event.preventDefault();
    setError('');
    const query = userQuery.trim();
    if (query.length < 2) {
      setError('Ingresá al menos 2 caracteres para buscar usuarios');
      return;
    }
    setSearchingUsers(true);
    try {
      const data = await socialAPI.searchUsers(query);
      setUserResults(data.users || []);
    } catch (err) {
      setError(err.message || 'No se pudo buscar usuarios');
    } finally {
      setSearchingUsers(false);
    }
  };

  const handleAddFriend = async (target) => {
    setError('');
    setBusyKey(`user-${target.id}`);
    try {
      const result = await socialAPI.sendFriendRequest(target.username);
      flash(result.message || 'Solicitud enviada');
      setUserResults((previous) => previous.map((item) => (
        item.id === target.id
          ? { ...item, friendship: result.status === 'accepted' ? 'friends' : 'outgoing' }
          : item
      )));
      await refreshFriends();
    } catch (err) {
      setError(err.message || 'No se pudo enviar la solicitud');
    } finally {
      setBusyKey('');
    }
  };

  const handleRespond = async (request, accept) => {
    setError('');
    setBusyKey(`req-${request.request_id}`);
    try {
      await socialAPI.respondFriendRequest(request.request_id, accept);
      flash(accept ? `Ahora sos amigo de ${request.username}` : 'Solicitud rechazada');
      await refreshFriends();
    } catch (err) {
      setError(err.message || 'No se pudo responder la solicitud');
    } finally {
      setBusyKey('');
    }
  };

  const handleRemoveFriend = async (friend) => {
    if (!window.confirm(`¿Eliminar la amistad o solicitud con ${friend.username}?`)) return;
    setError('');
    setBusyKey(`friend-${friend.user_id}`);
    try {
      await socialAPI.removeFriend(friend.user_id);
      flash('Contacto eliminado');
      await refreshFriends();
    } catch (err) {
      setError(err.message || 'No se pudo eliminar');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <>
    <div className="social-overlay" onClick={onClose}>
      <div
        className="social-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Amigos"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <div className="social-head-left">
            <span className="social-head-title"><Users size={18} /> Amigos</span>
            <div className="social-tabs">
              <button
                type="button"
                className={`social-tab ${activeTab === 'amigos' ? 'is-active' : ''}`}
                aria-pressed={activeTab === 'amigos'}
                onClick={() => setActiveTab('amigos')}
              >
                Amigos
              </button>
              <button
                type="button"
                className={`social-tab ${activeTab === 'clubes' ? 'is-active' : ''}`}
                aria-pressed={activeTab === 'clubes'}
                onClick={() => {
                  setActiveTab('clubes');
                  onOpenClubs();
                }}
              >
                Clubes
              </button>
            </div>
          </div>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="social-body">
          {error && <div className="anime-details-error">{error}</div>}
          {message && <div className="anime-details-message">{message}</div>}

          {loading ? (
            <div className="anime-details-loading">
              <Loader2 size={20} className="spin" /> Cargando amigos...
            </div>
          ) : (
            <>
              <section className="social-section">
                <h4><Search size={16} /> Buscar personas</h4>
                <form className="social-inline-form" onSubmit={handleSearchUsers}>
                  <input
                    type="text"
                    value={userQuery}
                    onChange={(event) => setUserQuery(event.target.value)}
                    className="anime-details-input"
                    placeholder="Nombre de usuario"
                    aria-label="Buscar usuarios"
                  />
                  <button type="submit" className="btn-details-primary" disabled={searchingUsers}>
                    <Search size={14} /> {searchingUsers ? 'Buscando...' : 'Buscar'}
                  </button>
                </form>
                {userResults.length > 0 && (
                  <ul className="social-list">
                    {userResults.map((result) => (
                      <li key={result.id} className="social-item">
                        <div className="social-user">
                          <Avatar url={result.avatar_url} alt={result.username} />
                          <span>{result.username}</span>
                        </div>
                        <div className="social-actions">
                          <button
                            type="button"
                            className="social-tab"
                            onClick={() => setProfileUsername(result.username)}
                          >
                            Perfil
                          </button>
                          {result.friendship === 'none' && (
                            <button
                              type="button"
                              className="btn-details-primary"
                              onClick={() => handleAddFriend(result)}
                              disabled={busyKey === `user-${result.id}`}
                            >
                              <UserPlus size={14} /> Agregar
                            </button>
                          )}
                          {result.friendship === 'outgoing' && <span className="social-note">Solicitud enviada</span>}
                          {result.friendship === 'incoming' && <span className="social-note">Te envió solicitud</span>}
                          {result.friendship === 'friends' && <span className="social-note">Ya son amigos</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {parties.length > 0 && (
                <section className="social-section">
                  <h4><Clapperboard size={16} /> Sesiones activas</h4>
                  <ul className="social-list">
                    {parties.map((party) => (
                      <li key={party.id} className="social-item">
                        <div className="social-user">
                          <span className="social-avatar"><Clapperboard size={16} /></span>
                          <span>{party.anime?.nombre} · Ep. {party.episode}</span>
                        </div>
                        <div className="social-actions">
                          <button type="button" className="btn-details-primary" onClick={() => setOpenPartyId(party.id)}>
                            Entrar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {threads.length > 0 && (
                <section className="social-section">
                  <h4><MessageCircle size={16} /> Mensajes</h4>
                  <ul className="social-list">
                    {threads.map((thread) => (
                      <li key={thread.friend_id} className="social-item">
                        <div className="social-user">
                          <Avatar url={thread.avatar_url} alt={thread.username} />
                          <span>
                            {thread.username}
                            {thread.unread > 0 && <span className="social-unread">{thread.unread}</span>}
                          </span>
                        </div>
                        <div className="social-actions">
                          <button
                            type="button"
                            className="btn-details-primary"
                            onClick={() => setChatFriend({
                              user_id: thread.friend_id,
                              username: thread.username,
                              avatar_url: thread.avatar_url
                            })}
                          >
                            <MessageCircle size={14} /> Abrir
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {friendsData.incoming.length > 0 && (
                <section className="social-section">
                  <h4><UserPlus size={16} /> Solicitudes recibidas</h4>
                  <ul className="social-list">
                    {friendsData.incoming.map((request) => (
                      <li key={request.request_id} className="social-item">
                        <div className="social-user">
                          <Avatar url={request.avatar_url} alt={request.username} />
                          <span>{request.username}</span>
                        </div>
                        <div className="social-actions">
                          <button
                            type="button"
                            className="social-tab"
                            onClick={() => setProfileUsername(request.username)}
                          >
                            Perfil
                          </button>
                          <button
                            type="button"
                            className="btn-details-primary"
                            onClick={() => handleRespond(request, true)}
                            disabled={busyKey === `req-${request.request_id}`}
                          >
                            <Check size={14} /> Aceptar
                          </button>
                          <button
                            type="button"
                            className="btn-details-danger"
                            onClick={() => handleRespond(request, false)}
                            disabled={busyKey === `req-${request.request_id}`}
                          >
                            <X size={14} /> Rechazar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="social-section">
                <h4><Users size={16} /> Tus amigos ({friendsData.friendsCount})</h4>
                {friendsData.friends.length === 0 ? (
                  <p className="anime-details-empty">Todavía no tenés amigos. Buscá a alguien por su nombre de usuario.</p>
                ) : (
                  <ul className="social-list">
                    {friendsData.friends.map((friend) => (
                      <li key={friend.friendship_id} className="social-item">
                        <div className="social-user">
                          <Avatar url={friend.avatar_url} alt={friend.username} />
                          <span>{friend.username}</span>
                        </div>
                        <div className="social-actions">
                          <button
                            type="button"
                            className="social-tab"
                            onClick={() => setProfileUsername(friend.username)}
                          >
                            Perfil
                          </button>
                          <button
                            type="button"
                            className="social-tab"
                            onClick={() => setChatFriend(friend)}
                          >
                            <MessageCircle size={14} /> Mensaje
                          </button>
                          <button
                            type="button"
                            className="social-tab"
                            onClick={() => setInviteFriend(friend)}
                          >
                            <Clapperboard size={14} /> Ver juntos
                          </button>
                          <button
                            type="button"
                            className="btn-details-danger"
                            onClick={() => handleRemoveFriend(friend)}
                            disabled={busyKey === `friend-${friend.user_id}`}
                          >
                            <Trash2 size={14} /> Eliminar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {friendsData.outgoing.length > 0 && (
                <section className="social-section">
                  <h4>Solicitudes enviadas</h4>
                  <ul className="social-list">
                    {friendsData.outgoing.map((request) => (
                      <li key={request.request_id} className="social-item">
                        <div className="social-user">
                          <Avatar url={request.avatar_url} alt={request.username} />
                          <span>{request.username}</span>
                        </div>
                        <div className="social-actions">
                          <button
                            type="button"
                            className="social-tab"
                            onClick={() => setProfileUsername(request.username)}
                          >
                            Perfil
                          </button>
                          <button
                            type="button"
                            className="btn-details-secondary"
                            onClick={() => handleRemoveFriend(request)}
                            disabled={busyKey === `friend-${request.user_id}`}
                          >
                            Cancelar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
    {profileUsername && (
      <PublicProfileModal
        username={profileUsername}
        onClose={() => setProfileUsername('')}
      />
    )}
    {chatFriend && (
      <DirectChatModal friend={chatFriend} onClose={() => setChatFriend(null)} />
    )}
    {(inviteFriend || openPartyId) && (
      <WatchPartyModal
        friend={inviteFriend || undefined}
        partyId={openPartyId || undefined}
        onClose={() => {
          setInviteFriend(null);
          setOpenPartyId(null);
          refreshFriends();
          socialAPI.getWatchParties().then((data) => setParties(data.parties || [])).catch(() => {});
          socialAPI.getDirectThreads().then((data) => setThreads(data.threads || [])).catch(() => {});
        }}
      />
    )}
    </>
  );
};

export default SocialModal;
