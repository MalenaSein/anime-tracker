import React, { useEffect } from 'react';
import {
  X, Lock, Users, FileText, MessageCircle, UserPlus, Pencil,
  LogOut, Loader2, User
} from 'lucide-react';

const ClubDetailModal = ({
  club,
  user,
  busyKey,
  onClose,
  onOpenPosts,
  onOpenChat,
  onEdit,
  onInvite,
  onLeave,
  onJoin
}) => {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const isOwner = club.owner_username === user?.username;
  const busy = busyKey === `club-${club.id}`;
  const memberCount = club.member_count ?? (club.members || []).length;

  return (
    <div className="social-overlay wa-club-profile-overlay" onClick={onClose}>
      <div
        className="social-modal wa-club-profile-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Perfil de ${club.name}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <span className="social-head-title"><Users size={18} /> Perfil del club</span>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="wa-club-detail-scroll">
        <div className="wa-club-detail-cover">
          {club.cover_url ? (
            <img src={club.cover_url} alt={`Portada de ${club.name}`} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          ) : (
            <span className="wa-club-detail-cover-placeholder">{club.name}</span>
          )}
        </div>

        <div className="wa-club-detail-identity">
          <span className="wa-club-detail-avatar">
            {club.avatar_url ? (
              <img src={club.avatar_url} alt={club.name} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
            ) : (
              <span className="wa-club-initials">{(club.name || '?').charAt(0).toUpperCase()}</span>
            )}
          </span>
          <div className="wa-club-detail-heading">
            <h3>
              {club.is_private && <Lock size={14} className="wa-club-lock" />}
              {club.name}
            </h3>
            <div className="wa-club-detail-meta">
              <span>@{club.owner_username}</span>
              <span>·</span>
              <span><Users size={13} /> {memberCount} {memberCount === 1 ? 'miembro' : 'miembros'}</span>
              {club.is_private && <span className="wa-club-detail-private"><Lock size={11} /> Privado</span>}
            </div>
          </div>
        </div>

        {club.description && <p className="wa-club-detail-desc">{club.description}</p>}

        <div className="wa-club-detail-actions">
          {club.joined && (
            <>
              <button type="button" className="btn-details-primary" onClick={onOpenPosts}>
                <FileText size={15} /> Publicaciones
              </button>
              <button type="button" className="btn-details-secondary" onClick={onOpenChat}>
                <MessageCircle size={15} /> Chat
              </button>
            </>
          )}
          {isOwner && (
            <>
              <button type="button" className="btn-details-secondary" onClick={onEdit}>
                <Pencil size={15} /> Editar
              </button>
              <button type="button" className="btn-details-secondary" onClick={onInvite}>
                <UserPlus size={15} /> Invitar
              </button>
            </>
          )}
          {club.joined && !isOwner && (
            <button
              type="button"
              className="btn-details-danger"
              onClick={onLeave}
              disabled={busy}
            >
              {busy ? <Loader2 size={15} className="spin" /> : <LogOut size={15} />} Salir
            </button>
          )}
          {!club.joined && !club.is_private && (
            <button
              type="button"
              className="btn-details-primary"
              onClick={onJoin}
              disabled={busy}
            >
              {busy ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />} Unirme
            </button>
          )}
          {!club.joined && club.is_private && (
            <span className="social-note"><Lock size={12} /> Necesitás una invitación para unirte</span>
          )}
        </div>

        {(club.members || []).length > 0 && (
          <div className="wa-club-detail-members">
            <h4><User size={15} /> Miembros</h4>
            <ul className="social-list">
              {(club.members || []).map((member) => (
                <li key={member.user_id} className="social-item">
                  <div className="social-user">
                    <span className="wa-avatar" style={{ width: 36, height: 36 }}>
                      {member.avatar_url ? (
                        <img src={member.avatar_url} alt={member.username} onError={(event) => { event.currentTarget.style.display = 'none'; }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <User size={18} />
                      )}
                    </span>
                    <span>{member.username}</span>
                  </div>
                  {member.role === 'owner' && <span className="social-note">Dueño</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};

export default ClubDetailModal;
