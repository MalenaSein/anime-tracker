import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Users, Plus, Trash2, LogOut, Loader2, User,
  MessageSquare, FileText, Send, X, Search, Lock, UserPlus, Check, Mail
} from 'lucide-react';
import { clubAPI } from '../services/api';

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

const ClubsPage = ({ user, initialClubId = null, onBack }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [clubs, setClubs] = useState([]);
  const [clubsHasMore, setClubsHasMore] = useState(false);
  const [loadingMoreClubs, setLoadingMoreClubs] = useState(false);
  const [clubQuery, setClubQuery] = useState('');
  const [newClub, setNewClub] = useState({ name: '', description: '', is_private: false });
  const [creatingClub, setCreatingClub] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [invitations, setInvitations] = useState([]);
  const [clubInvites, setClubInvites] = useState([]);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [selectedClub, setSelectedClub] = useState(null);
  const [clubTab, setClubTab] = useState('posts');
  const [clubPosts, setClubPosts] = useState([]);
  const [clubPostsHasMore, setClubPostsHasMore] = useState(false);
  const [clubPostsNextCursor, setClubPostsNextCursor] = useState(null);
  const [clubPostsLoadingMore, setClubPostsLoadingMore] = useState(false);
  const [clubMessages, setClubMessages] = useState([]);
  const [postContent, setPostContent] = useState('');
  const [chatContent, setChatContent] = useState('');
  const [sendingPost, setSendingPost] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const chatEndRef = useRef(null);
  const clubDetailRef = useRef(null);
  const messageTimerRef = useRef(null);
  const clubRequestRef = useRef(0);
  const pendingMessagesRef = useRef(new Map());
  const firstSearchRef = useRef(true);

  const flash = (text) => {
    setMessage(text);
    window.clearTimeout(messageTimerRef.current);
    messageTimerRef.current = window.setTimeout(() => setMessage(''), 3000);
  };

  useEffect(() => () => window.clearTimeout(messageTimerRef.current), []);

  // Combina la lista del servidor con los mensajes enviados localmente que
  // todavía no aparecen en la respuesta (POST vs. GET en vuelo), para no
  // perder mensajes optimistas ni duplicarlos.
  const applyMessages = (incoming) => {
    const serverMessages = incoming || [];
    const serverIds = new Set(serverMessages.map((item) => item.id));
    pendingMessagesRef.current.forEach((_value, id) => {
      if (serverIds.has(id)) pendingMessagesRef.current.delete(id);
    });
    const pending = Array.from(pendingMessagesRef.current.values())
      .filter((item) => !serverIds.has(item.id));
    setClubMessages(
      [...serverMessages, ...pending]
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        .slice(-100)
    );
  };

  const loadClubFeed = async (clubId, requestId = clubRequestRef.current) => {
    setLoadingFeed(true);
    try {
      const [postsData, messagesData] = await Promise.all([
        clubAPI.getPosts(clubId, { limit: 30, before: clubPostsNextCursor }),
        clubAPI.getMessages(clubId, { limit: 50 })
      ]);
      if (requestId !== clubRequestRef.current) return;
      setClubPosts(postsData?.posts || []);
      setClubPostsHasMore(Boolean(postsData?.hasMore));
      setClubPostsNextCursor(postsData?.nextCursor || null);
      applyMessages(messagesData?.messages || []);
    } finally {
      if (requestId === clubRequestRef.current) setLoadingFeed(false);
    }
  };

  const loadMorePosts = async () => {
    if (!clubPostsNextCursor || clubPostsLoadingMore) return;
    setClubPostsLoadingMore(true);
    try {
      const data = await clubAPI.getPosts(selectedClub.id, { limit: 30, before: clubPostsNextCursor });
      if (!data) return;
      setClubPosts((previous) => [...previous, ...(data.posts || [])]);
      setClubPostsHasMore(Boolean(data.hasMore));
      setClubPostsNextCursor(data.nextCursor || null);
    } finally {
      setClubPostsLoadingMore(false);
    }
  };

  const resetPendingMessages = () => {
    pendingMessagesRef.current.clear();
  };

  useEffect(() => {
    let cancelled = false;
    const requestId = ++clubRequestRef.current;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [clubData, inviteData] = await Promise.all([
          clubAPI.getAll(),
          clubAPI.getMyInvitations()
        ]);
        if (cancelled) return;
        setClubs(clubData.clubs || []);
        setClubsHasMore(Boolean(clubData.hasMore));
        setInvitations(inviteData?.invitations || []);

        if (initialClubId) {
          let detail = null;
          try {
            detail = await clubAPI.get(initialClubId);
          } catch (detailError) {
            // Un club privado sin membresía da 403: no es un error si hay
            // una invitación pendiente; la tarjeta de invitaciones lo resuelve.
            const hasInvite = (inviteData?.invitations || []).some(
              (item) => String(item.club_id) === String(initialClubId)
            );
            if (!hasInvite) {
              throw detailError;
            }
          }
          if (cancelled || requestId !== clubRequestRef.current) return;
          if (!detail) return;
          setSelectedClub(detail);
          setClubTab('posts');
          if (detail.joined) {
            setLoadingFeed(true);
            try {
              const [postsData, messagesData] = await Promise.all([
                clubAPI.getPosts(detail.id),
                clubAPI.getMessages(detail.id)
              ]);
              if (!cancelled && requestId === clubRequestRef.current) {
                setClubPosts(postsData?.posts || []);
                applyMessages(messagesData?.messages || []);
              }
            } catch (feedError) {
              if (!cancelled) setError(feedError.message || 'No se pudo cargar la actividad del club');
            } finally {
              if (!cancelled && requestId === clubRequestRef.current) setLoadingFeed(false);
            }
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudieron cargar los clubes');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialClubId]);

  // Búsqueda server-side con debounce. Se salta el primer render porque la
  // carga inicial ya la hace el efecto de montaje.
  useEffect(() => {
    if (firstSearchRef.current) {
      firstSearchRef.current = false;
      return undefined;
    }
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      try {
        const data = await clubAPI.getAll(clubQuery.trim());
        if (!cancelled) {
          setClubs(data.clubs || []);
          setClubsHasMore(Boolean(data.hasMore));
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudieron cargar los clubes');
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [clubQuery]);

  useEffect(() => {
    if (!selectedClub?.joined || !selectedClub?.id || clubTab !== 'chat') return undefined;
    let cancelled = false;
    const refreshMessages = async () => {
      try {
        const data = await clubAPI.getMessages(selectedClub.id);
        if (!cancelled) applyMessages(data.messages || []);
      } catch {
        return undefined;
      }
    };
    const timer = window.setInterval(refreshMessages, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedClub?.joined, selectedClub?.id, clubTab]);

  useEffect(() => {
    if (clubTab === 'chat' && chatEndRef.current?.scrollIntoView) {
      chatEndRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [clubMessages.length, clubTab]);

  useEffect(() => {
    if (selectedClub?.id && clubDetailRef.current?.scrollIntoView) {
      clubDetailRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedClub?.id]);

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
      const created = await clubAPI.create({
        name,
        description: newClub.description.trim(),
        is_private: newClub.is_private
      });
      setClubs((previous) => [{ ...created, joined: true }, ...previous]);
      setNewClub({ name: '', description: '', is_private: false });
      setSelectedClub({ ...created, joined: true, members: [] });
      await handleViewClub(created);
      flash('Club creado');
    } catch (err) {
      setError(err.message || 'No se pudo crear el club');
    } finally {
      setCreatingClub(false);
    }
  };

  const handleViewClub = async (club) => {
    const requestId = ++clubRequestRef.current;
    resetPendingMessages();
    setError('');
    setSelectedClub(club);
    setClubTab('posts');
    setClubPosts([]);
    setClubMessages([]);
    setPostContent('');
    setChatContent('');
    try {
      const detail = await clubAPI.get(club.id);
      if (requestId !== clubRequestRef.current) return;
      setSelectedClub(detail);
      if (detail.joined) {
        try {
          await loadClubFeed(detail.id, requestId);
        } catch (feedError) {
          if (requestId === clubRequestRef.current) {
            setError(feedError.message || 'No se pudo cargar la actividad del club');
          }
        }
      }
    } catch (err) {
      if (requestId === clubRequestRef.current) {
        setError(err.message || 'No se pudo cargar el club');
      }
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
        resetPendingMessages();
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
        resetPendingMessages();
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
        resetPendingMessages();
      }
      flash('Club eliminado');
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el club');
    } finally {
      setBusyKey('');
    }
  };

  const loadClubInvites = async (clubId) => {
    try {
      const data = await clubAPI.getInvitations(clubId);
      setClubInvites(data?.invitations || []);
    } catch {
      setClubInvites([]);
    }
  };

  const handleRespondInvitation = async (invitation, accept) => {
    setError('');
    setBusyKey(`invite-${invitation.id}`);
    try {
      const result = await clubAPI.respondInvitation(invitation.id, accept);
      setInvitations((previous) => previous.filter((item) => item.id !== invitation.id));
      if (accept && result?.club) {
        setClubs((previous) => {
          const exists = previous.some((item) => item.id === result.club.id);
          if (exists) {
            return previous.map((item) => (
              item.id === result.club.id
                ? { ...item, joined: true, member_count: result.club.member_count }
                : item
            ));
          }
          return [{ ...result.club, joined: true }, ...previous];
        });
        setSelectedClub(result.club);
        setClubTab('posts');
        try {
          await loadClubFeed(result.club.id);
        } catch (feedError) {
          setError(feedError.message || 'No se pudo cargar la actividad del club');
        }
      }
      flash(accept ? `Te uniste a ${invitation.club_name}` : `Rechazaste la invitación a ${invitation.club_name}`);
    } catch (err) {
      setError(err.message || 'No se pudo responder la invitación');
    } finally {
      setBusyKey('');
    }
  };

  const handleInvite = async (event) => {
    event.preventDefault();
    if (!selectedClub) return;
    const username = inviteUsername.trim();
    if (!username) {
      setError('Ingresá el nombre de usuario a invitar');
      return;
    }
    setError('');
    setInviteBusy(true);
    try {
      await clubAPI.invite(selectedClub.id, username);
      setInviteUsername('');
      await loadClubInvites(selectedClub.id);
      flash(`Invitación enviada a ${username}`);
    } catch (err) {
      setError(err.message || 'No se pudo enviar la invitación');
    } finally {
      setInviteBusy(false);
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
    const requestId = clubRequestRef.current;
    const clubId = selectedClub.id;
    try {
      const created = await clubAPI.createMessage(clubId, content);
      if (requestId === clubRequestRef.current) {
        pendingMessagesRef.current.set(created.id, created);
        setClubMessages((previous) => [...previous, created].slice(-100));
      }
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

  const handleCloseClub = () => {
    resetPendingMessages();
    setSelectedClub(null);
    setClubTab('posts');
    setClubPosts([]);
    setClubMessages([]);
    setPostContent('');
    setChatContent('');
  };

  // La búsqueda ahora la resuelve el backend (`GET /api/clubs?q=`).
  const filteredClubs = clubs;
  const myClubs = filteredClubs.filter((club) => club.joined);
  const publicClubs = filteredClubs.filter((club) => !club.joined && !club.is_private);

  const loadMoreClubs = async () => {
    if (loadingMoreClubs || !clubsHasMore) return;
    setLoadingMoreClubs(true);
    try {
      const data = await clubAPI.getAll(clubQuery.trim(), { offset: clubs.length });
      setClubs((previous) => {
        const seen = new Set(previous.map((item) => item.id));
        return [...previous, ...(data.clubs || []).filter((item) => !seen.has(item.id))];
      });
      setClubsHasMore(Boolean(data.hasMore));
    } catch (err) {
      setError(err.message || 'No se pudieron cargar más clubes');
    } finally {
      setLoadingMoreClubs(false);
    }
  };

  const isOwner = (club) => club?.owner_username === user?.username;
  const selectedIsOwner = isOwner(selectedClub);

  useEffect(() => {
    if (selectedClub?.id && selectedIsOwner) {
      loadClubInvites(selectedClub.id);
    } else {
      setClubInvites([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClub?.id, selectedIsOwner]);

  const renderClubRow = (club) => {
    const owner = isOwner(club);
    const selected = selectedClub?.id === club.id;
    const initial = (club.name || '?').trim().charAt(0).toUpperCase();
    return (
      <li key={club.id} className={`clubs-twitter-club-row ${selected ? 'is-selected' : ''}`}>
        <button
          type="button"
          className="clubs-twitter-club-main"
          onClick={() => handleViewClub(club)}
        >
          <span className="clubs-twitter-avatar">{initial}</span>
          <span className="clubs-twitter-club-text">
            <strong>
              {club.is_private && (
                <Lock size={12} className="clubs-twitter-lock" aria-label="Club privado" />
              )}
              {club.name}
            </strong>
            <small>
              {club.is_private ? 'Privado · ' : ''}
              {club.member_count} {club.member_count === 1 ? 'miembro' : 'miembros'}
              {club.description ? ` · ${club.description}` : ''}
            </small>
          </span>
        </button>
        {!club.joined ? (
          club.is_private ? (
            <span className="clubs-twitter-locked-badge" title="Club privado">
              <Lock size={12} />
            </span>
          ) : (
            <button
              type="button"
              className="clubs-twitter-join-mini"
              onClick={() => handleJoinClub(club)}
              disabled={busyKey === `club-${club.id}`}
            >
              Unirme
            </button>
          )
        ) : (
          <span className="clubs-twitter-joined-badge">{owner ? 'Dueño' : 'Unido'}</span>
        )}
      </li>
    );
  };

  return (
    <div
      className={`clubs-page clubs-twitter ${selectedClub ? 'clubs-page--detail-open' : ''}`}
      aria-label="Página de clubes"
    >
      <div className="clubs-twitter-top">
        <div className="clubs-twitter-top-left">
          {onBack && (
            <button
              type="button"
              className="clubs-twitter-round-btn"
              onClick={onBack}
              aria-label="Volver a mis animes"
              title="Volver a mis animes"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <h2 className="clubs-page-title">Clubes</h2>
            <span className="clubs-twitter-top-subtitle">Comunidad anime</span>
          </div>
        </div>
        <button
          type="button"
          className="clubs-twitter-top-create"
          onClick={() => setShowCreateForm((open) => !open)}
        >
          <Plus size={16} /> {showCreateForm ? 'Cerrar' : 'Crear club'}
        </button>
      </div>

      {error && <div className="anime-details-error">{error}</div>}
      {message && <div className="anime-details-message">{message}</div>}

      {loading ? (
        <div className="anime-details-loading">
          <Loader2 size={20} className="spin" /> Cargando clubes...
        </div>
      ) : (
        <div className="clubs-twitter-layout">
          <aside className="clubs-twitter-sidebar" aria-label="Lista de clubes">
            {showCreateForm && (
              <div className="clubs-twitter-card">
                <div className="clubs-twitter-card-head">
                  <span>Nuevo club</span>
                  <button
                    type="button"
                    className="social-icon-btn"
                    onClick={() => setShowCreateForm(false)}
                    aria-label="Cerrar formulario de club"
                  >
                    <X size={15} />
                  </button>
                </div>
                <form className="clubs-twitter-create-form" onSubmit={handleCreateClub}>
                  <input
                    type="text"
                    value={newClub.name}
                    onChange={(event) => setNewClub({ ...newClub, name: event.target.value })}
                    className="anime-details-input"
                    placeholder="Nombre del club"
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
                  <label className="clubs-twitter-private-toggle">
                    <input
                      type="checkbox"
                      checked={newClub.is_private}
                      onChange={(event) => setNewClub({ ...newClub, is_private: event.target.checked })}
                    />
                    <span><Lock size={12} /> Club privado (solo por invitación)</span>
                  </label>
                  <button type="submit" className="clubs-twitter-publish" disabled={creatingClub}>
                    <Plus size={14} /> {creatingClub ? 'Creando...' : 'Crear club'}
                  </button>
                </form>
              </div>
            )}

            <div className="clubs-twitter-search">
              <Search size={15} />
              <input
                type="text"
                value={clubQuery}
                onChange={(event) => setClubQuery(event.target.value)}
                placeholder="Buscar clubes"
                aria-label="Filtrar clubes"
              />
            </div>

            {invitations.length > 0 && (
              <div className="clubs-twitter-card clubs-twitter-invites">
                <div className="clubs-twitter-card-head">
                  <span><Mail size={14} /> Invitaciones ({invitations.length})</span>
                </div>
                <ul className="clubs-twitter-invite-list">
                  {invitations.map((invitation) => (
                    <li key={invitation.id} className="clubs-twitter-invite-row">
                      <div className="clubs-twitter-invite-info">
                        <strong>
                          {invitation.is_private && <Lock size={12} className="clubs-twitter-lock" />}
                          {invitation.club_name}
                        </strong>
                        <small>@{invitation.inviter_username} te invitó</small>
                      </div>
                      <div className="clubs-twitter-invite-actions">
                        <button
                          type="button"
                          className="clubs-twitter-invite-accept"
                          title="Aceptar"
                          aria-label={`Aceptar invitación a ${invitation.club_name}`}
                          onClick={() => handleRespondInvitation(invitation, true)}
                          disabled={busyKey === `invite-${invitation.id}`}
                        >
                          <Check size={14} />
                        </button>
                        <button
                          type="button"
                          className="clubs-twitter-invite-decline"
                          title="Rechazar"
                          aria-label={`Rechazar invitación a ${invitation.club_name}`}
                          onClick={() => handleRespondInvitation(invitation, false)}
                          disabled={busyKey === `invite-${invitation.id}`}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="clubs-twitter-side-head">
              <span>Mis clubes</span>
              <span>{myClubs.length}</span>
            </div>
            {myClubs.length === 0 ? (
              <div className="clubs-twitter-card clubs-twitter-side-empty">
                Todavía no pertenecés a ningún club.
              </div>
            ) : (
              <ul className="clubs-twitter-club-list">
                {myClubs.map(renderClubRow)}
              </ul>
            )}

            <div className="clubs-twitter-side-head">
              <span>Clubes públicos</span>
              <span>{publicClubs.length}</span>
            </div>
            {publicClubs.length === 0 ? (
              <div className="clubs-twitter-card clubs-twitter-side-empty">
                No hay clubes públicos para unirte.
              </div>
            ) : (
              <ul className="clubs-twitter-club-list">
                {publicClubs.map(renderClubRow)}
              </ul>
            )}

            {clubsHasMore && (
              <button
                type="button"
                className="clubs-twitter-join-mini"
                style={{ width: '100%', marginTop: '0.5rem' }}
                onClick={loadMoreClubs}
                disabled={loadingMoreClubs}
              >
                {loadingMoreClubs ? 'Cargando...' : 'Cargar más clubes'}
              </button>
            )}
          </aside>

          <section className="clubs-twitter-main" ref={clubDetailRef} aria-label="Detalle del club">
            {selectedClub ? (
              <>
                <div className="clubs-twitter-club-header">
                  <div className="clubs-twitter-banner" />
                  <div className="clubs-twitter-club-header-body">
                    <div className="clubs-twitter-club-identity">
                      <span className="clubs-twitter-avatar lg">
                        {(selectedClub.name || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="clubs-twitter-club-header-actions">
                        <button
                          type="button"
                          className="clubs-twitter-mobile-back"
                          onClick={handleCloseClub}
                        >
                          <ArrowLeft size={15} /> Clubes
                        </button>
                        {!selectedClub.joined && !selectedClub.is_private && (
                          <button
                            type="button"
                            className="clubs-twitter-publish"
                            onClick={() => handleJoinClub(selectedClub)}
                            disabled={busyKey === `club-${selectedClub.id}`}
                          >
                            Unirme al club
                          </button>
                        )}
                        {selectedClub.joined && !selectedIsOwner && (
                          <button
                            type="button"
                            className="clubs-twitter-following-btn"
                            title="Salir del club"
                            aria-label="Salir del club"
                            onClick={() => handleLeaveClub(selectedClub)}
                            disabled={busyKey === `club-${selectedClub.id}`}
                          >
                            <LogOut size={14} />
                            <span className="clubs-twitter-following-label">Salir del club</span>
                          </button>
                        )}
                        {selectedIsOwner && (
                          <button
                            type="button"
                            className="clubs-twitter-delete-btn"
                            onClick={() => handleDeleteClub(selectedClub)}
                            disabled={busyKey === `club-${selectedClub.id}`}
                          >
                            <Trash2 size={14} /> Eliminar
                          </button>
                        )}
                      </div>
                    </div>
                    <h3>
                      {selectedClub.name}
                      {selectedClub.is_private && (
                        <span className="clubs-twitter-private-badge"><Lock size={12} /> Privado</span>
                      )}
                    </h3>
                    <div className="clubs-twitter-handle">
                      Dueño: @{selectedClub.owner_username} · {selectedClub.member_count}{' '}
                      {selectedClub.member_count === 1 ? 'miembro' : 'miembros'}
                    </div>
                    {selectedClub.description && (
                      <p className="clubs-twitter-club-desc">{selectedClub.description}</p>
                    )}
                  </div>
                </div>

                {selectedIsOwner && (
                  <div className="clubs-twitter-card clubs-twitter-owner-invite">
                    <div className="clubs-twitter-card-head">
                      <span><UserPlus size={14} /> Invitar al club</span>
                    </div>
                    <form className="clubs-twitter-invite-form" onSubmit={handleInvite}>
                      <input
                        type="text"
                        value={inviteUsername}
                        onChange={(event) => setInviteUsername(event.target.value)}
                        className="anime-details-input"
                        placeholder="Nombre de usuario"
                        aria-label="Usuario a invitar"
                      />
                      <button
                        type="submit"
                        className="clubs-twitter-publish"
                        disabled={inviteBusy || !inviteUsername.trim()}
                      >
                        {inviteBusy ? 'Enviando...' : 'Invitar'}
                      </button>
                    </form>
                    {clubInvites.length > 0 ? (
                      <ul className="clubs-twitter-invite-pending">
                        {clubInvites.map((invite) => (
                          <li key={invite.id}>
                            <Avatar url={invite.avatar_url} alt={invite.username} />
                            <span>{invite.username}</span>
                            <small>pendiente</small>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="social-note">Invita a tus amigos por su nombre de usuario.</p>
                    )}
                  </div>
                )}

                {selectedClub.joined ? (
                  <>
                    <div className="clubs-twitter-tabs" role="tablist" aria-label="Actividad del club">
                      <button
                        type="button"
                        role="tab"
                        className={`clubs-twitter-tab ${clubTab === 'posts' ? 'is-active' : ''}`}
                        onClick={() => setClubTab('posts')}
                        aria-selected={clubTab === 'posts'}
                      >
                        <FileText size={15} /> Publicaciones
                      </button>
                      <button
                        type="button"
                        role="tab"
                        className={`clubs-twitter-tab ${clubTab === 'chat' ? 'is-active' : ''}`}
                        onClick={() => setClubTab('chat')}
                        aria-selected={clubTab === 'chat'}
                      >
                        <MessageSquare size={15} /> Chat grupal
                      </button>
                      <button
                        type="button"
                        role="tab"
                        className={`clubs-twitter-tab ${clubTab === 'members' ? 'is-active' : ''}`}
                        onClick={() => setClubTab('members')}
                        aria-selected={clubTab === 'members'}
                      >
                        <Users size={15} /> Miembros ({selectedClub.member_count ?? (selectedClub.members || []).length})
                      </button>
                    </div>

                    {loadingFeed ? (
                      <div className="anime-details-loading">
                        <Loader2 size={16} className="spin" /> Cargando actividad...
                      </div>
                    ) : clubTab === 'posts' ? (
                      <>
                        <form className="clubs-twitter-composer" onSubmit={handleCreatePost}>
                          <span className="clubs-twitter-avatar sm">
                            {(user?.username || '?').charAt(0).toUpperCase()}
                          </span>
                          <div className="clubs-twitter-composer-body">
                            <textarea
                              value={postContent}
                              onChange={(event) => setPostContent(event.target.value)}
                              placeholder="¿Qué está pasando en el club?"
                              aria-label="Publicación para el club"
                              maxLength={1000}
                              rows={3}
                            />
                            <div className="clubs-twitter-composer-foot">
                              <span className="social-note">{postContent.length}/1000</span>
                              <button
                                type="submit"
                                className="clubs-twitter-publish"
                                disabled={sendingPost || !postContent.trim()}
                              >
                                {sendingPost ? 'Publicando...' : 'Publicar'}
                              </button>
                            </div>
                          </div>
                        </form>
                        {clubPosts.length === 0 ? (
                          <div className="clubs-twitter-empty">
                            <FileText size={28} />
                            <strong>Todavía no hay publicaciones</strong>
                            <span>Escribí la primera para iniciar la conversación.</span>
                          </div>
                        ) : (<>
                          <ul className="clubs-twitter-feed">
                            {clubPosts.map((post) => (
                              <li key={post.id} className="clubs-twitter-post">
                                <Avatar url={post.avatar_url} alt={post.username} />
                                <div className="clubs-twitter-post-body">
                                  <div className="clubs-twitter-post-head">
                                    <span className="clubs-twitter-post-user">
                                      {post.username}
                                      <span className="clubs-twitter-post-time">{formatClubDate(post.created_at)}</span>
                                    </span>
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
                                  <p className="clubs-twitter-post-text">{post.content}</p>
                                </div>
                              </li>
                            ))}
                          </ul>
                          {clubPostsHasMore && !clubPostsLoadingMore && (
                            <button
                              type="button"
                              className="btn-details-primary"
                              onClick={loadMorePosts}
                            >
                              Cargar más publicaciones
                            </button>
                          )}
                        </>)}
                      </>
                    ) : clubTab === 'chat' ? (
                      <>
                        <div className="clubs-twitter-chat" aria-label="Chat grupal">
                          {clubMessages.length === 0 ? (
                            <div className="clubs-twitter-empty">
                              <MessageSquare size={28} />
                              <strong>Todavía no hay mensajes</strong>
                              <span>Iniciá la conversación con el club.</span>
                            </div>
                          ) : (
                            <ul className="clubs-twitter-chat-list">
                              {clubMessages.map((item) => {
                                const own = item.user_id === user?.dbId;
                                return (
                                  <li
                                    key={item.id}
                                    className={`clubs-twitter-chat-item${own ? ' own' : ''}`}
                                  >
                                    <Avatar url={item.avatar_url} alt={item.username} />
                                    <div className="clubs-twitter-chat-bubble">
                                      {!own && <strong>{item.username}</strong>}
                                      <p>{item.content}</p>
                                      <small>
                                        {formatClubDate(item.created_at)}
                                        {item.can_delete && (
                                          <button
                                            type="button"
                                            className="social-icon-btn clubs-twitter-chat-delete"
                                            onClick={() => handleDeleteMessage(item)}
                                            disabled={busyKey === `message-${item.id}`}
                                            aria-label={`Eliminar mensaje de ${item.username}`}
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        )}
                                      </small>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          <div ref={chatEndRef} />
                        </div>
                        <form className="clubs-twitter-chat-form" onSubmit={handleCreateMessage}>
                          <input
                            type="text"
                            value={chatContent}
                            onChange={(event) => setChatContent(event.target.value)}
                            placeholder="Escribí un mensaje..."
                            aria-label="Mensaje para el chat del club"
                            maxLength={500}
                          />
                          <button
                            type="submit"
                            className="clubs-twitter-publish"
                            disabled={sendingMessage || !chatContent.trim()}
                          >
                            <Send size={14} /> {sendingMessage ? 'Enviando...' : 'Enviar'}
                          </button>
                        </form>
                      </>
                    ) : (
                      <ul className="clubs-twitter-members-list">
                        {(selectedClub.members || []).map((member) => (
                          <li key={member.user_id} className="clubs-twitter-member">
                            <Avatar url={member.avatar_url} alt={member.username} />
                            <span>{member.username}</span>
                            {member.role === 'owner' && <span className="clubs-twitter-joined-badge">Dueño</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <div className="clubs-twitter-join-prompt">
                    <p className="clubs-twitter-club-desc">
                      Unite al club para ver las publicaciones y participar del chat grupal.
                    </p>
                    <button
                      type="button"
                      className="clubs-twitter-publish"
                      onClick={() => handleJoinClub(selectedClub)}
                      disabled={busyKey === `club-${selectedClub.id}`}
                    >
                      Unirme al club
                    </button>
                    <ul className="clubs-twitter-members-list">
                      {(selectedClub.members || []).map((member) => (
                        <li key={member.user_id} className="clubs-twitter-member">
                          <Avatar url={member.avatar_url} alt={member.username} />
                          <span>{member.username}</span>
                          {member.role === 'owner' && <span className="clubs-twitter-joined-badge">Dueño</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <div className="clubs-twitter-empty">
                <Users size={34} />
                <strong>Elegí un club</strong>
                <span>Seleccioná un club de la lista para ver sus publicaciones y chat.</span>
              </div>
            )}
          </section>

          <aside className="clubs-twitter-aside" aria-label="Información de clubes">
            <div className="clubs-twitter-card">
              <h4><Users size={16} /> Comunidad</h4>
              <p className="clubs-twitter-aside-text">
                {clubs.length} {clubs.length === 1 ? 'club disponible' : 'clubes disponibles'} ·{' '}
                {clubs.filter((club) => club.joined).length} {clubs.filter((club) => club.joined).length === 1 ? 'unido' : 'unidos'}
              </p>
            </div>
            {selectedClub && (
              <div className="clubs-twitter-card">
                <h4><MessageSquare size={16} /> Sobre este club</h4>
                <p className="clubs-twitter-aside-text">
                  Creado por <strong>@{selectedClub.owner_username}</strong>
                </p>
                <p className="clubs-twitter-aside-text">
                  {(selectedClub.members || []).length} {(selectedClub.members || []).length === 1 ? 'miembro visible' : 'miembros visibles'}
                </p>
                <div className="clubs-twitter-aside-members">
                  {(selectedClub.members || []).slice(0, 6).map((member) => (
                    <span key={member.user_id} title={member.username}>
                      <Avatar url={member.avatar_url} alt={member.username} />
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="clubs-twitter-card">
              <h4>Reglas del club</h4>
              <p className="clubs-twitter-aside-text">
                Respetá a los miembros, compartí recomendaciones y evitá spoilers sin aviso.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

export default ClubsPage;
