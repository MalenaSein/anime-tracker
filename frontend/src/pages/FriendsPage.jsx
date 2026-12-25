import React, { useEffect, useRef, useState } from 'react';
import {
  X, Users, UserPlus, Check, Search, Trash2, Loader2, User, MessageCircle,
  Clapperboard, MessageSquare, Plus, Edit3, Send
} from 'lucide-react';
import { socialAPI, clubAPI } from '../services/api';
import PublicProfileModal from '../components/PublicProfileModal';
import DirectChatModal from '../components/DirectChatModal';
import WatchPartyModal from '../components/WatchPartyModal';

const EMPTY_FRIENDS = { friends: [], incoming: [], outgoing: [], friendsCount: 0 };

const Avatar = ({ url, alt, size = 40 }) => (
  <span className="wa-avatar">
    {url ? (
      <img src={url} alt={alt} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
    ) : (
      <User size={Math.round(size * 0.55)} />
    )}
  </span>
);

const ClubAvatar = ({ name, url, size = 40 }) => (
  <span className="wa-avatar wa-club-avatar">
    {url ? (
      <img src={url} alt={name} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
    ) : (
      <span className="wa-club-initials">{name ? name.charAt(0).toUpperCase() : '?'}</span>
    )}
  </span>
);

const FriendsPage = ({ user, onBack, onOpenClubs }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [friendsData, setFriendsData] = useState(EMPTY_FRIENDS);
  const [clubs, setClubs] = useState([]);
  const [clubsHasMore, setClubsHasMore] = useState(false);
  const [clubsLoadingMore, setClubsLoadingMore] = useState(false);
  const [clubsOffset, setClubsOffset] = useState(0);
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [clubQuery, setClubQuery] = useState('');
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [searchingClubs, setSearchingClubs] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [threads, setThreads] = useState([]);
  const [parties, setParties] = useState([]);
  const [chatFriend, setChatFriend] = useState(null);
  const [inviteFriend, setInviteFriend] = useState(null);
  const [openPartyId, setOpenPartyId] = useState(null);
  const [activeTab, setActiveTab] = useState('amigos');
  const [creatingClub, setCreatingClub] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubDesc, setNewClubDesc] = useState('');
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

  const loadClubs = async (append = false) => {
    try {
      const data = await clubAPI.getAll(clubQuery, { limit: 20, offset: append ? clubsOffset : 0 });
      if (append) {
        setClubs((previous) => [...previous, ...data.clubs]);
        setClubsOffset(data.nextOffset);
      } else {
        setClubs(data.clubs);
        setClubsOffset(data.nextOffset);
      }
      setClubsHasMore(data.hasMore);
    } catch (err) {
      if (!append) setError(err.message || 'No se pudo cargar los clubes');
    }
  };

  useEffect(() => {
    setError('');
    setMessage('');
    setUserResults([]);
    setUserQuery('');
    setClubs([]);
    setClubsOffset(0);
    setClubQuery('');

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
        if (activeTab === 'clubes') {
          await loadClubs();
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudo cargar la comunidad');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [activeTab]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onBack();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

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

  const handleSearchClubs = async (event) => {
    event.preventDefault();
    setError('');
    const query = clubQuery.trim();
    if (query.length < 2) {
      setError('Ingresá al menos 2 caracteres para buscar clubes');
      return;
    }
    setSearchingClubs(true);
    try {
      const data = await clubAPI.getAll(query, { limit: 20, offset: 0 });
      setClubs(data.clubs);
      setClubsOffset(data.nextOffset);
      setClubsHasMore(data.hasMore);
    } catch (err) {
      setError(err.message || 'No se pudo buscar clubes');
    } finally {
      setSearchingClubs(false);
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

  const handleJoinClub = async (club) => {
    setBusyKey(`club-${club.id}`);
    try {
      await clubAPI.join(club.id);
      flash(`Te uniste a ${club.name}`);
      setClubs((previous) => previous.map((c) => c.id === club.id ? { ...c, joined: true } : c));
    } catch (err) {
      setError(err.message || 'No se pudo unir al club');
    } finally {
      setBusyKey('');
    }
  };

  const handleLeaveClub = async (club) => {
    if (!window.confirm(`¿Salir del club ${club.name}?`)) return;
    setBusyKey(`club-${club.id}`);
    try {
      await clubAPI.leave(club.id);
      flash(`Saliste de ${club.name}`);
      setClubs((previous) => previous.map((c) => c.id === club.id ? { ...c, joined: false } : c));
    } catch (err) {
      setError(err.message || 'No se pudo salir del club');
    } finally {
      setBusyKey('');
    }
  };

  const handleCreateClub = async (event) => {
    event.preventDefault();
    setError('');
    const name = newClubName.trim();
    const desc = newClubDesc.trim();
    if (name.length < 3) {
      setError('El nombre debe tener al menos 3 caracteres');
      return;
    }
    setBusyKey('create-club');
    try {
      const data = await clubAPI.create({ name, description: desc });
      flash('Club creado');
      setCreatingClub(false);
      setNewClubName('');
      setNewClubDesc('');
      setClubs((previous) => [data, ...previous]);
    } catch (err) {
      setError(err.message || 'No se pudo crear el club');
    } finally {
      setBusyKey('');
    }
  };

  const unreadByFriend = React.useMemo(() => {
    const map = {};
    (threads || []).forEach((t) => { map[t.friend_id] = t.unread || 0; });
    return map;
  }, [threads]);

  const lastMsgByFriend = React.useMemo(() => {
    const map = {};
    (threads || []).forEach((t) => { map[t.friend_id] = t; });
    return map;
  }, [threads]);

  const friendsWithUnread = React.useMemo(() => {
    return (friendsData.friends || []).map((friend) => ({
      ...friend,
      unread: unreadByFriend[friend.user_id] || 0,
      lastMsg: lastMsgByFriend[friend.user_id] || null
    })).sort((a, b) => {
      const aUnread = a.unread || 0;
      const bUnread = b.unread || 0;
      if (bUnread !== aUnread) return bUnread - aUnread;
      const aTime = a.lastMsg ? new Date(a.lastMsg.updated_at || a.lastMsg.created_at || 0).getTime() : 0;
      const bTime = b.lastMsg ? new Date(b.lastMsg.updated_at || b.lastMsg.created_at || 0).getTime() : 0;
      return bTime - aTime;
    });
  }, [friendsData.friends, unreadByFriend, lastMsgByFriend]);

  const formatTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
  };

  return (
    <div className="friends-page">
      <div className="friends-head">
        <div className="wa-head-left">
          <span className="wa-title">{activeTab === 'amigos' ? 'Amigos' : 'Clubes'}</span>
          <div className="wa-tabs">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'amigos' ? 'nav-tab-active' : ''}`}
              aria-pressed={activeTab === 'amigos'}
              onClick={() => setActiveTab('amigos')}
            >
              Amigos
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'clubes' ? 'nav-tab-active' : ''}`}
              aria-pressed={activeTab === 'clubes'}
              onClick={() => setActiveTab('clubes')}
            >
              Clubes
            </button>
          </div>
        </div>
        {activeTab === 'clubes' && (
          <button type="button" className="wa-new-club" onClick={() => setCreatingClub(true)}>
            <Plus size={18} /> Nuevo club
          </button>
        )}
      </div>

      {creatingClub && (
        <div className="wa-create-club-card">
          <h3>Crear club</h3>
          <form onSubmit={handleCreateClub} className="wa-create-club-form">
            <input
              type="text"
              value={newClubName}
              onChange={(event) => setNewClubName(event.target.value)}
              placeholder="Nombre del club"
              className="wa-create-input"
              maxLength={80}
            />
            <textarea
              value={newClubDesc}
              onChange={(event) => setNewClubDesc(event.target.value)}
              placeholder="Descripción (opcional)"
              className="wa-create-textarea"
              maxLength={300}
            />
            <div className="wa-create-actions">
              <button type="button" className="wa-create-cancel" onClick={() => setCreatingClub(false)}>
                Cancelar
              </button>
              <button type="submit" className="wa-create-save" disabled={busyKey === 'create-club'}>
                {busyKey === 'create-club' ? 'Creando...' : 'Crear club'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="friends-body">
        {error && <div className="anime-details-error">{error}</div>}
        {message && <div className="anime-details-message">{message}</div>}

        {loading ? (
          <div className="anime-details-loading">
            <Loader2 size={20} className="spin" /> Cargando...
          </div>
        ) : activeTab === 'amigos' ? (
          <>
            <section className="wa-section">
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
                <ul className="social-list wa-search-results">
                  {userResults.map((result) => (
                    <li key={result.id} className="social-item wa-user-item">
                      <div className="social-user">
                        <Avatar url={result.avatar_url} alt={result.username} />
                        <span>{result.username}</span>
                      </div>
                      <div className="social-actions">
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
                        {result.friendship === 'outgoing' && <span className="social-note">Enviada</span>}
                        {result.friendship === 'incoming' && <span className="social-note">Solicitud</span>}
                        {result.friendship === 'friends' && <span className="social-note">Amigos</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {friendsData.incoming.length > 0 && (
              <section className="wa-section">
                <h4><UserPlus size={16} /> Solicitudes recibidas</h4>
                <ul className="social-list wa-requests-list">
                  {friendsData.incoming.map((request) => (
                    <li key={request.request_id} className="social-item wa-request-item">
                      <div className="social-user">
                        <Avatar url={request.avatar_url} alt={request.username} />
                        <span>{request.username}</span>
                      </div>
                      <div className="social-actions">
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

            <section className="wa-section">
              <h4><Users size={16} /> Tus amigos ({friendsData.friendsCount})</h4>
              {friendsWithUnread.length === 0 ? (
                <p className="anime-details-empty">Todavía no tenés amigos. Buscá a alguien por su nombre de usuario.</p>
              ) : (
                <ul className="social-list wa-friends-list">
                  {friendsWithUnread.map((friend) => {
                    const unread = friend.unread || 0;
                    const lastMsg = friend.lastMsg;
                    return (
                      <li
                        key={friend.friendship_id}
                        className={`social-item wa-friend-item ${unread > 0 ? 'wa-friend-unread' : ''}`}
                        onClick={() => setChatFriend(friend)}
                      >
                        <div className="wa-friend-left">
                          <Avatar url={friend.avatar_url} alt={friend.username} size={50} />
                          <div className="wa-friend-info">
                            <div className="wa-friend-name">{friend.username}</div>
                            <div className="wa-finder-preview">
                              {lastMsg && lastMsg.content ? lastMsg.content : 'Sin mensajes aún'}
                              {unread > 0 && ` (${unread} nuevos)`}
                            </div>
                          </div>
                          <div className="wa-friend-meta">
                            <div className="wa-friend-time">{formatTime(lastMsg?.updated_at || lastMsg?.created_at)}</div>
                            {unread > 0 && (
                              <span className="wa-unread-badge">{unread}</span>
                            )}
                          </div>
                        </div>
                        <div className="wa-friend-actions">
                          <button type="button" className="wa-action-btn" title="Mensaje">
                            <MessageCircle size={16} />
                          </button>
                          <button type="button" className="wa-action-btn" title="Perfil" onClick={(e) => {
                            e.stopPropagation();
                            setProfileUsername(friend.username);
                          }}>
                            <User size={16} />
                          </button>
                          <button type="button" className="wa-action-btn wa-action-delete" title="Eliminar" onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveFriend(friend);
                          }}>
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {parties.length > 0 && (
              <section className="wa-section">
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
          </>
        ) : (
          <>
            <section className="wa-section">
              <h4><MessageSquare size={16} /> Buscar clubes</h4>
              <form className="social-inline-form" onSubmit={handleSearchClubs}>
                <input
                  type="text"
                  value={clubQuery}
                  onChange={(event) => setClubQuery(event.target.value)}
                  className="anime-details-input"
                  placeholder="Nombre del club"
                  aria-label="Buscar clubes"
                />
                <button type="submit" className="btn-details-primary" disabled={searchingClubs}>
                  <Search size={14} /> {searchingClubs ? 'Buscando...' : 'Buscar'}
                </button>
              </form>
            </section>

            <section className="wa-section">
              <h4><Users size={16} /> Clubes ({clubs.length})</h4>
              {clubs.length === 0 ? (
                <p className="anime-details-empty">No hay clubes. Creá uno o buscá uno por su nombre.</p>
              ) : (
                <ul className="social-list wa-clubs-list">
                  {clubs.map((club) => (
                    <li
                      key={club.id}
                      className={`social-item wa-club-item ${club.joined ? 'wa-club-joined' : ''}`}
                      onClick={() => onOpenClubs(club.id)}
                    >
                      <div className="wa-club-left">
                        <ClubAvatar name={club.name} url={club.avatar_url} size={50} />
                        <div className="wa-club-info">
                          <div className="wa-club-name">{club.name}</div>
                          <div className="wa-club-preview">
                            {club.description ? club.description : `${club.member_count || 0} miembros`}
                          </div>
                        </div>
                        <div className="wa-club-meta">
                          {club.joined ? (
                            <span className="wa-club-joined-badge">Únido</span>
                          ) : (
                            <span className="wa-club-time">{club.member_count || 0} miembros</span>
                          )}
                        </div>
                      </div>
                      <div className="wa-club-actions">
                        {club.joined ? (
                          <button
                            type="button"
                            className="btn-details-secondary wa-club-leave-btn"
                            onClick={(e) => { e.stopPropagation(); handleLeaveClub(club); }}
                            disabled={busyKey === `club-${club.id}`}
                          >
                            Salir
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-details-primary wa-club-join-btn"
                            onClick={(e) => { e.stopPropagation(); handleJoinClub(club); }}
                            disabled={busyKey === `club-${club.id}`}
                          >
                            Unirme
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {clubsHasMore && !clubsLoadingMore && (
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={() => {
                    setClubsLoadingMore(true);
                    loadClubs(true).finally(() => setClubsLoadingMore(false));
                  }}
                >
                  Cargar más clubes
                </button>
              )}
            </section>
          </>
        )}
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
    </div>
  );
};

export default FriendsPage;
