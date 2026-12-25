import React, { useEffect, useRef, useState } from 'react';
import {
  X, Users, UserPlus, Check, Search, Plus, Trash2,
  LogOut, Loader2, User, MessageSquare, FileText, Send
} from 'lucide-react';
import { socialAPI, clubAPI } from '../services/api';

const EMPTY_FRIENDS = { friends: [], incoming: [], outgoing: [], friendsCount: 0 };

const formatClubDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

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

const SocialModal = ({ show, onClose, user, initialTab = 'friends' }) => {
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [friendsData, setFriendsData] = useState(EMPTY_FRIENDS);
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [clubs, setClubs] = useState([]);
  const [clubQuery, setClubQuery] = useState('');
  const [newClub, setNewClub] = useState({ name: '', description: '' });
  const [creatingClub, setCreatingClub] = useState(false);
  const [selectedClub, setSelectedClub] = useState(null);
  const [clubTab, setClubTab] = useState('posts');
  const [clubPosts, setClubPosts] = useState([]);
  const [clubMessages, setClubMessages] = useState([]);
  const [postContent, setPostContent] = useState('');
  const [chatContent, setChatContent] = useState('');
  const [sendingPost, setSendingPost] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const chatEndRef = useRef(null);
  const clubDetailRef = useRef(null);
  const [busyKey, setBusyKey] = useState('');

  const flash = (text) => {
    setMessage(text);
    window.setTimeout(() => setMessage(''), 3000);
  };

  const refreshFriends = async () => {
    const data = await socialAPI.getFriends();
    setFriendsData(data);
  };

  useEffect(() => {
    if (!show) return;
    setTab(initialTab || 'friends');
    setError('');
    setMessage('');
    setUserResults([]);
    setUserQuery('');
    setSelectedClub(null);
    setClubTab('posts');
    setClubPosts([]);
    setClubMessages([]);
    setPostContent('');
    setChatContent('');
    setLoadingFeed(false);

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [friends, clubData] = await Promise.all([
          socialAPI.getFriends(),
          clubAPI.getAll()
        ]);
        if (cancelled) return;
        setFriendsData(friends);
        setClubs(clubData.clubs || []);
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudo cargar la comunidad');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [show, initialTab]);

  useEffect(() => {
    if (!show) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [show, onClose]);

  useEffect(() => {
    if (!show || !selectedClub?.joined || !selectedClub?.id || clubTab !== 'chat') return undefined;
    let cancelled = false;
    const refreshMessages = async () => {
      try {
        const data = await clubAPI.getMessages(selectedClub.id);
        if (!cancelled) setClubMessages(data.messages || []);
      } catch {
        return undefined;
      }
    };
    const timer = window.setInterval(refreshMessages, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [show, selectedClub?.joined, selectedClub?.id, clubTab]);

  useEffect(() => {
    if (show && clubTab === 'chat') {
      chatEndRef.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [clubMessages.length, clubTab, show]);

  useEffect(() => {
    if (show && selectedClub?.id) {
      clubDetailRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }, [show, selectedClub?.id]);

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

  const handleCreateClub = async (event) => {
    event.preventDefault();
    setError('');
    const name = newClub.name.trim();
    if (name.length < 3 || name.length > 80) {
      setError('El nombre del club debe tener entre 3 y 80 caracteres');
      return;
    }
    setCreatingClub(true);
    try {
      const created = await clubAPI.create({ name, description: newClub.description.trim() });
      setClubs((previous) => [{ ...created, joined: true }, ...previous]);
      setNewClub({ name: '', description: '' });
      setSelectedClub({ ...created, joined: true, members: [] });
      await handleViewClub(created);
      flash('Club creado');
    } catch (err) {
      setError(err.message || 'No se pudo crear el club');
    } finally {
      setCreatingClub(false);
    }
  };

  const loadClubFeed = async (clubId) => {
    setLoadingFeed(true);
    try {
      const [postsData, messagesData] = await Promise.all([
        clubAPI.getPosts(clubId),
        clubAPI.getMessages(clubId)
      ]);
      setClubPosts(postsData?.posts || []);
      setClubMessages(messagesData?.messages || []);
    } finally {
      setLoadingFeed(false);
    }
  };

  const handleViewClub = async (club) => {
    setError('');
    setSelectedClub(club);
    setClubTab('posts');
    setClubPosts([]);
    setClubMessages([]);
    setPostContent('');
    setChatContent('');
    try {
      const detail = await clubAPI.get(club.id);
      setSelectedClub(detail);
      if (detail.joined) {
        try {
          await loadClubFeed(detail.id);
        } catch (feedError) {
          setError(feedError.message || 'No se pudo cargar la actividad del club');
        }
      }
    } catch (err) {
      setError(err.message || 'No se pudo cargar el club');
    }
  };

  const handleJoinClub = async (club) => {
    setError('');
    setBusyKey(`club-${club.id}`);
    try {
      const detail = await clubAPI.join(club.id);
      setClubs((previous) => previous.map((item) => (
        item.id === club.id
          ? { ...item, joined: true, member_count: detail.member_count }
          : item
      )));
      if (selectedClub?.id === club.id) {
        setSelectedClub(detail);
        setClubTab('posts');
        setPostContent('');
        setChatContent('');
        try {
          await loadClubFeed(club.id);
        } catch (feedError) {
          setError(feedError.message || 'No se pudo cargar la actividad del club');
        }
      }
      flash(`Te uniste a ${club.name}`);
    } catch (err) {
      setError(err.message || 'No se pudo unir al club');
    } finally {
      setBusyKey('');
    }
  };

  const handleLeaveClub = async (club) => {
    setError('');
    setBusyKey(`club-${club.id}`);
    try {
      await clubAPI.leave(club.id);
      setClubs((previous) => previous.map((item) => (
        item.id === club.id
          ? { ...item, joined: false, member_count: Math.max(0, item.member_count - 1) }
          : item
      )));
      if (selectedClub?.id === club.id) {
        setSelectedClub({
          ...selectedClub,
          joined: false,
          member_count: Math.max(0, selectedClub.member_count - 1),
          members: (selectedClub.members || []).filter((member) => member.user_id !== user?.dbId)
        });
        setClubTab('posts');
        setClubPosts([]);
        setClubMessages([]);
        setPostContent('');
        setChatContent('');
      }
      flash(`Saliste de ${club.name}`);
    } catch (err) {
      setError(err.message || 'No se pudo salir del club');
    } finally {
      setBusyKey('');
    }
  };

  const handleDeleteClub = async (club) => {
    if (!window.confirm(`¿Eliminar el club "${club.name}"?`)) return;
    setError('');
    setBusyKey(`club-${club.id}`);
    try {
      await clubAPI.remove(club.id);
      setClubs((previous) => previous.filter((item) => item.id !== club.id));
      if (selectedClub?.id === club.id) {
        setSelectedClub(null);
        setClubTab('posts');
        setClubPosts([]);
        setClubMessages([]);
        setPostContent('');
        setChatContent('');
      }
      flash('Club eliminado');
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el club');
    } finally {
      setBusyKey('');
    }
  };

  const handleCreatePost = async (event) => {
    event.preventDefault();
    if (!selectedClub) return;
    const content = postContent.trim();
    if (!content) {
      setError('Escribí algo para publicar');
      return;
    }
    if (content.length > 1000) {
      setError('La publicación no puede superar los 1000 caracteres');
      return;
    }
    setError('');
    setSendingPost(true);
    try {
      const created = await clubAPI.createPost(selectedClub.id, content);
      setClubPosts((previous) => [created, ...previous]);
      setPostContent('');
      flash('Publicación creada');
    } catch (err) {
      setError(err.message || 'No se pudo publicar');
    } finally {
      setSendingPost(false);
    }
  };

  const handleDeletePost = async (post) => {
    if (!selectedClub) return;
    if (!window.confirm('¿Eliminar esta publicación?')) return;
    setError('');
    setBusyKey(`post-${post.id}`);
    try {
      await clubAPI.deletePost(selectedClub.id, post.id);
      setClubPosts((previous) => previous.filter((item) => item.id !== post.id));
      flash('Publicación eliminada');
    } catch (err) {
      setError(err.message || 'No se pudo eliminar la publicación');
    } finally {
      setBusyKey('');
    }
  };

  const handleCreateMessage = async (event) => {
    event.preventDefault();
    if (!selectedClub) return;
    const content = chatContent.trim();
    if (!content) {
      setError('Escribí un mensaje para enviar');
      return;
    }
    if (content.length > 500) {
      setError('El mensaje no puede superar los 500 caracteres');
      return;
    }
    setError('');
    setSendingMessage(true);
    try {
      const created = await clubAPI.createMessage(selectedClub.id, content);
      setClubMessages((previous) => [...previous, created].slice(-100));
      setChatContent('');
    } catch (err) {
      setError(err.message || 'No se pudo enviar el mensaje');
    } finally {
      setSendingMessage(false);
    }
  };

  const handleDeleteMessage = async (messageItem) => {
    if (!selectedClub) return;
    if (!window.confirm('¿Eliminar este mensaje?')) return;
    setError('');
    setBusyKey(`message-${messageItem.id}`);
    try {
      await clubAPI.deleteMessage(selectedClub.id, messageItem.id);
      setClubMessages((previous) => previous.filter((item) => item.id !== messageItem.id));
      flash('Mensaje eliminado');
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el mensaje');
    } finally {
      setBusyKey('');
    }
  };

  const filteredClubs = clubs.filter((club) => {
    const query = clubQuery.trim().toLowerCase();
    if (!query) return true;
    return (club.name || '').toLowerCase().includes(query)
      || (club.description || '').toLowerCase().includes(query);
  });

  const isOwner = (club) => club?.owner_username === user?.username;
  const selectedIsOwner = isOwner(selectedClub);

  return (
    <div className="social-overlay" onClick={onClose}>
      <div
        className="social-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Amigos y clubes"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <button
            type="button"
            className="social-tab"
            onClick={() => setTab('friends')}
            aria-pressed={tab === 'friends'}
          >
            <Users size={16} /> Amigos
          </button>
          <button
            type="button"
            className="social-tab"
            onClick={() => setTab('clubs')}
            aria-pressed={tab === 'clubs'}
          >
            <UserPlus size={16} /> Clubes
          </button>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="social-body">
          {error && <div className="anime-details-error">{error}</div>}
          {message && <div className="anime-details-message">{message}</div>}

          {loading ? (
            <div className="anime-details-loading">
              <Loader2 size={20} className="spin" /> Cargando comunidad...
            </div>
          ) : tab === 'friends' ? (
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
                      </li>
                    ))}
                  </ul>
                )}
              </section>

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
                        <button
                          type="button"
                          className="btn-details-danger"
                          onClick={() => handleRemoveFriend(friend)}
                          disabled={busyKey === `friend-${friend.user_id}`}
                        >
                          <Trash2 size={14} /> Eliminar
                        </button>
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
                        <button
                          type="button"
                          className="btn-details-secondary"
                          onClick={() => handleRemoveFriend(request)}
                          disabled={busyKey === `friend-${request.user_id}`}
                        >
                          Cancelar
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <>
              <section className="social-section">
                <h4><Plus size={16} /> Crear club</h4>
                <form className="social-create-form" onSubmit={handleCreateClub}>
                  <input
                    type="text"
                    value={newClub.name}
                    onChange={(event) => setNewClub({ ...newClub, name: event.target.value })}
                    className="anime-details-input"
                    placeholder="Nombre del club (3 a 80 caracteres)"
                    aria-label="Nombre del club"
                  />
                  <input
                    type="text"
                    value={newClub.description}
                    onChange={(event) => setNewClub({ ...newClub, description: event.target.value })}
                    className="anime-details-input"
                    placeholder="Descripción breve (opcional)"
                    aria-label="Descripción del club"
                  />
                  <button type="submit" className="btn-details-primary" disabled={creatingClub}>
                    <Plus size={14} /> {creatingClub ? 'Creando...' : 'Crear club'}
                  </button>
                </form>
              </section>

              <section className="social-section">
                <h4><Users size={16} /> Clubes ({filteredClubs.length})</h4>
                <input
                  type="text"
                  value={clubQuery}
                  onChange={(event) => setClubQuery(event.target.value)}
                  className="anime-details-input social-filter"
                  placeholder="Filtrar clubes..."
                  aria-label="Filtrar clubes"
                />
                {filteredClubs.length === 0 ? (
                  <p className="anime-details-empty">No hay clubes todavía. Creá el primero.</p>
                ) : (
                  <ul className="social-list">
                    {filteredClubs.map((club) => {
                      const owner = isOwner(club);
                      return (
                        <li key={club.id} className="social-item social-club-item">
                          <div className="social-club-info">
                            <strong>{club.name}</strong>
                            <span className="social-note">
                              {club.member_count} {club.member_count === 1 ? 'miembro' : 'miembros'} · Dueño: {club.owner_username}
                            </span>
                            {club.description && <span className="social-club-desc">{club.description}</span>}
                          </div>
                          <div className="social-actions">
                            <button
                              type="button"
                              className="btn-details-secondary"
                              onClick={() => handleViewClub(club)}
                            >
                              Ver
                            </button>
                            {!club.joined && (
                              <button
                                type="button"
                                className="btn-details-primary"
                                onClick={() => handleJoinClub(club)}
                                disabled={busyKey === `club-${club.id}`}
                              >
                                Unirme
                              </button>
                            )}
                            {club.joined && !owner && (
                              <button
                                type="button"
                                className="btn-details-secondary"
                                onClick={() => handleLeaveClub(club)}
                                disabled={busyKey === `club-${club.id}`}
                              >
                                <LogOut size={14} /> Salir
                              </button>
                            )}
                            {owner && (
                              <button
                                type="button"
                                className="btn-details-danger"
                                onClick={() => handleDeleteClub(club)}
                                disabled={busyKey === `club-${club.id}`}
                              >
                                <Trash2 size={14} /> Eliminar
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {selectedClub && (
                <section
                  ref={clubDetailRef}
                  className="social-section social-club-detail"
                  aria-label="Detalle del club"
                >
                  <div className="social-club-detail-head">
                    <h4>{selectedClub.name}</h4>
                    <button
                      type="button"
                      className="anime-details-close"
                      onClick={() => setSelectedClub(null)}
                      aria-label="Cerrar detalle del club"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  {selectedClub.description && (
                    <p className="social-club-desc">{selectedClub.description}</p>
                  )}
                  <p className="social-note">
                    Dueño: {selectedClub.owner_username} · {selectedClub.member_count} {selectedClub.member_count === 1 ? 'miembro' : 'miembros'}
                  </p>
                  <div className="social-actions">
                    {!selectedClub.joined && (
                      <button
                        type="button"
                        className="btn-details-primary"
                        onClick={() => handleJoinClub(selectedClub)}
                        disabled={busyKey === `club-${selectedClub.id}`}
                      >
                        Unirme al club
                      </button>
                    )}
                    {selectedClub.joined && !selectedIsOwner && (
                      <button
                        type="button"
                        className="btn-details-secondary"
                        onClick={() => handleLeaveClub(selectedClub)}
                        disabled={busyKey === `club-${selectedClub.id}`}
                      >
                        Salir del club
                      </button>
                    )}
                    {selectedIsOwner && (
                      <button
                        type="button"
                        className="btn-details-danger"
                        onClick={() => handleDeleteClub(selectedClub)}
                        disabled={busyKey === `club-${selectedClub.id}`}
                      >
                        Eliminar club
                      </button>
                    )}
                  </div>
                  {selectedClub.joined ? (
                    <>
                      <div className="social-subtabs" aria-label="Actividad del club">
                        <button
                          type="button"
                          className="social-subtab"
                          onClick={() => setClubTab('posts')}
                          aria-pressed={clubTab === 'posts'}
                        >
                          <FileText size={14} /> Publicaciones
                        </button>
                        <button
                          type="button"
                          className="social-subtab"
                          onClick={() => setClubTab('chat')}
                          aria-pressed={clubTab === 'chat'}
                        >
                          <MessageSquare size={14} /> Chat grupal
                        </button>
                        <button
                          type="button"
                          className="social-subtab"
                          onClick={() => setClubTab('members')}
                          aria-pressed={clubTab === 'members'}
                        >
                          <Users size={14} /> Miembros ({selectedClub.member_count ?? (selectedClub.members || []).length})
                        </button>
                      </div>
                      {loadingFeed ? (
                        <div className="anime-details-loading">
                          <Loader2 size={16} className="spin" /> Cargando actividad...
                        </div>
                      ) : clubTab === 'posts' ? (
                        <>
                          <form className="social-create-form" onSubmit={handleCreatePost}>
                            <textarea
                              value={postContent}
                              onChange={(event) => setPostContent(event.target.value)}
                              className="anime-details-input club-post-textarea"
                              placeholder="Compartí una recomendación o novedad con el club..."
                              aria-label="Publicación para el club"
                              maxLength={1000}
                              rows={3}
                            />
                            <div className="club-form-foot">
                              <span className="social-note">{postContent.length}/1000</span>
                              <button
                                type="submit"
                                className="btn-details-primary"
                                disabled={sendingPost || !postContent.trim()}
                              >
                                <FileText size={14} /> {sendingPost ? 'Publicando...' : 'Publicar'}
                              </button>
                            </div>
                          </form>
                          {clubPosts.length === 0 ? (
                            <p className="anime-details-empty">Todavía no hay publicaciones. Escribí la primera.</p>
                          ) : (
                            <ul className="club-feed">
                              {clubPosts.map((post) => (
                                <li key={post.id} className="club-feed-item">
                                  <div className="club-feed-head">
                                    <div className="social-user">
                                      <Avatar url={post.avatar_url} alt={post.username} />
                                      <strong>{post.username}</strong>
                                    </div>
                                    <div className="club-feed-meta">
                                      <span className="social-note">{formatClubDate(post.created_at)}</span>
                                      {post.can_delete && (
                                        <button
                                          type="button"
                                          className="social-icon-btn"
                                          onClick={() => handleDeletePost(post)}
                                          disabled={busyKey === `post-${post.id}`}
                                          aria-label={`Eliminar publicación de ${post.username}`}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="club-feed-content">{post.content}</p>
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      ) : clubTab === 'chat' ? (
                        <>
                          <div className="club-chat" aria-label="Chat grupal">
                            {clubMessages.length === 0 ? (
                              <p className="anime-details-empty">Todavía no hay mensajes. Iniciá la conversación.</p>
                            ) : (
                              <ul className="club-chat-list">
                                {clubMessages.map((item) => (
                                  <li
                                    key={item.id}
                                    className={`club-chat-item${item.user_id === user?.dbId ? ' own' : ''}`}
                                  >
                                    <div className="club-chat-head">
                                      <div className="social-user">
                                        <Avatar url={item.avatar_url} alt={item.username} />
                                        <strong>{item.username}</strong>
                                      </div>
                                      <div className="club-chat-meta">
                                        <span className="social-note">{formatClubDate(item.created_at)}</span>
                                        {item.can_delete && (
                                          <button
                                            type="button"
                                            className="social-icon-btn"
                                            onClick={() => handleDeleteMessage(item)}
                                            disabled={busyKey === `message-${item.id}`}
                                            aria-label={`Eliminar mensaje de ${item.username}`}
                                          >
                                            <Trash2 size={14} />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    <p className="club-chat-text">{item.content}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <div ref={chatEndRef} />
                          </div>
                          <form className="social-inline-form club-chat-form" onSubmit={handleCreateMessage}>
                            <input
                              type="text"
                              value={chatContent}
                              onChange={(event) => setChatContent(event.target.value)}
                              className="anime-details-input"
                              placeholder="Escribí un mensaje..."
                              aria-label="Mensaje para el chat del club"
                              maxLength={500}
                            />
                            <button
                              type="submit"
                              className="btn-details-primary"
                              disabled={sendingMessage || !chatContent.trim()}
                            >
                              <Send size={14} /> {sendingMessage ? 'Enviando...' : 'Enviar'}
                            </button>
                          </form>
                        </>
                      ) : (
                        <ul className="social-members">
                          {(selectedClub.members || []).map((member) => (
                            <li key={member.user_id}>
                              <Avatar url={member.avatar_url} alt={member.username} />
                              <span>{member.username}</span>
                              {member.role === 'owner' && <span className="social-note">Dueño</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="social-note">
                        Unite al club para ver las publicaciones y participar del chat grupal.
                      </p>
                      <ul className="social-members">
                        {(selectedClub.members || []).map((member) => (
                          <li key={member.user_id}>
                            <Avatar url={member.avatar_url} alt={member.username} />
                            <span>{member.username}</span>
                            {member.role === 'owner' && <span className="social-note">Dueño</span>}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SocialModal;
