import React, { useEffect, useState } from 'react';
import { X, UserPlus, Loader2, User, Send } from 'lucide-react';
import { clubAPI } from '../services/api';

const Avatar = ({ url, alt, size = 36 }) => (
  <span className="wa-avatar" style={{ width: size, height: size }}>
    {url ? (
      <img src={url} alt={alt} onError={(event) => { event.currentTarget.style.display = 'none'; }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    ) : (
      <User size={Math.round(size * 0.55)} />
    )}
  </span>
);

const ClubInviteModal = ({ club, onClose }) => {
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [invites, setInvites] = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(true);

  const loadInvites = async () => {
    setLoadingInvites(true);
    try {
      const data = await clubAPI.getInvitations(club.id);
      setInvites(data?.invitations || []);
    } catch {
      setInvites([]);
    } finally {
      setLoadingInvites(false);
    }
  };

  useEffect(() => {
    loadInvites();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [club.id]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const value = username.trim();
    if (!value) {
      setError('Ingresá el nombre de usuario a invitar');
      return;
    }
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await clubAPI.invite(club.id, value);
      setUsername('');
      setMessage(`Invitación enviada a ${value}`);
      await loadInvites();
    } catch (err) {
      setError(err.message || 'No se pudo enviar la invitación');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wa-club-invite-modal" role="dialog" aria-modal="true" aria-label={`Invitar a ${club.name}`}>
      <div className="wa-club-invite-header">
        <button type="button" className="wa-action-btn" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="wa-club-invite-title">
          <UserPlus size={18} />
          <span className="wa-club-invite-name">Invitar a {club.name}</span>
        </div>
      </div>

      <div className="wa-club-invite-body">
        {error && <div className="anime-details-error">{error}</div>}
        {message && <div className="anime-details-message">{message}</div>}

        <form className="social-inline-form" onSubmit={handleSubmit}>
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="anime-details-input"
            placeholder="Nombre de usuario"
            aria-label="Usuario a invitar"
            autoComplete="off"
          />
          <button type="submit" className="btn-details-primary wa-invite-send-btn" disabled={busy || !username.trim()}>
            {busy ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
            <span className="hide-mobile">Invitar</span>
          </button>
        </form>

        <h4 className="wa-club-invite-subtitle">Invitaciones pendientes</h4>
        {loadingInvites ? (
          <div className="anime-details-loading"><Loader2 size={18} className="spin" /> Cargando...</div>
        ) : invites.length === 0 ? (
          <p className="anime-details-empty">Todavía no invitaste a nadie.</p>
        ) : (
          <ul className="social-list wa-club-invite-list">
            {invites.map((invite) => (
              <li key={invite.id} className="social-item">
                <div className="social-user">
                  <Avatar url={invite.avatar_url} alt={invite.username} />
                  <span>{invite.username}</span>
                </div>
                <span className="social-note">pendiente</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default ClubInviteModal;
