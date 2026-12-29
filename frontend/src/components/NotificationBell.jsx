import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell, CheckCheck, Loader2, UserPlus, Users, Calendar,
  MessageCircle, Clapperboard, User
} from 'lucide-react';
import { notificationAPI } from '../services/api';
import { useI18n } from '../i18n';

const CLUB_TYPES = ['club_post', 'club_chat', 'club_invite'];
const FRIEND_TYPES = ['friend_request', 'friend_accepted', 'watch_party_invite', 'watch_party_message'];

function isExternalHttpUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value, window.location.origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return url.origin !== window.location.origin;
  } catch {
    return false;
  }
}

function formatRelativeTime(value, t, formatDate) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return t('notif.relative.now');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('notif.relative.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('notif.relative.hours', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('notif.relative.days', { count: days });
  return formatDate(date);
}

function notificationHeadline(notification) {
  if (notification.type === 'direct_message' && notification.actor_username) {
    return notification.actor_username;
  }
  return notification.title;
}

// Miniatura por tipo: portada del anime, avatar del club (o iniciales) y
// avatar del remitente. Reutiliza el lenguaje visual de Amigos/Clubes.
function NotificationThumb({ notification }) {
  const { type, anime_imagen, club_avatar, club_name, actor_avatar } = notification;

  if (type === 'calendar') {
    return (
      <span className="notification-thumb">
        {anime_imagen
          ? <img src={anime_imagen} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          : <Calendar size={18} />}
      </span>
    );
  }

  if (CLUB_TYPES.includes(type)) {
    const initial = club_name ? club_name.charAt(0).toUpperCase() : null;
    return (
      <span className="notification-thumb">
        {club_avatar
          ? <img src={club_avatar} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          : (initial ? <span className="notification-thumb-initial">{initial}</span> : <Users size={18} />)}
      </span>
    );
  }

  if (type === 'friend_request') {
    return (
      <span className="notification-thumb">
        {actor_avatar
          ? <img src={actor_avatar} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          : <UserPlus size={18} />}
      </span>
    );
  }

  if (type === 'watch_party_invite' || type === 'watch_party_message') {
    return (
      <span className="notification-thumb">
        {actor_avatar
          ? <img src={actor_avatar} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          : <Clapperboard size={18} />}
      </span>
    );
  }

  if (type === 'direct_message') {
    return (
      <span className="notification-thumb">
        {actor_avatar
          ? <img src={actor_avatar} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          : <MessageCircle size={18} />}
      </span>
    );
  }

  return (
    <span className="notification-thumb">
      <User size={18} />
    </span>
  );
}

const NotificationBell = ({ onOpenSocial, onOpenClubs, onOpenChat, onOpenCalendar }) => {
  const { t, formatDate } = useI18n();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const wrapRef = useRef(null);
  // Ids marcados como leídos localmente que el servidor todavía no reflejó.
  // Evita que el polling de fondo revierta el estado optimista.
  const pendingReadRef = useRef(new Set());

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await notificationAPI.getAll();
      const incoming = data.notifications || [];
      incoming.forEach((item) => {
        if (item.read && pendingReadRef.current.has(item.id)) {
          pendingReadRef.current.delete(item.id);
        }
      });
      const merged = incoming.map((item) => (
        pendingReadRef.current.has(item.id) ? { ...item, read: true } : item
      ));
      const serverUnread = Number(data.unreadCount) || 0;
      const stillUnreadLocally = incoming.filter(
        (item) => !item.read && pendingReadRef.current.has(item.id)
      ).length;
      setNotifications(merged);
      setUnreadCount(Math.max(0, serverUnread - stillUnreadLocally));
      setNextCursor(data.nextCursor || null);
      setError('');
    } catch (err) {
      if (!silent) setError(err.message || t('notif.loadError'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
    const interval = window.setInterval(() => load(true), 30000);
    const handleFocus = () => load(true);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) load(true);
  };

  const handleNotificationClick = (notification) => {
    if (!notification.read) {
      pendingReadRef.current.add(notification.id);
      setNotifications((previous) => previous.map((item) => (
        item.id === notification.id ? { ...item, read: true } : item
      )));
      setUnreadCount((count) => Math.max(0, count - 1));
      notificationAPI.markRead(notification.id).catch(() => {
        pendingReadRef.current.delete(notification.id);
        load(true);
      });
    }

    if (notification.type === 'direct_message') {
      setOpen(false);
      if (onOpenChat && notification.actor_id) {
        onOpenChat(notification.actor_id);
      } else if (onOpenSocial) {
        onOpenSocial('friends');
      }
      return;
    }

    if (FRIEND_TYPES.includes(notification.type)) {
      setOpen(false);
      if (onOpenSocial) onOpenSocial('friends');
      return;
    }

    if (CLUB_TYPES.includes(notification.type)) {
      setOpen(false);
      if (onOpenClubs) {
        let clubId = Number(notification.club_id) || null;
        if (!clubId) {
          try {
            const url = new URL(notification.link || '', window.location.origin);
            const raw = url.searchParams.get('club');
            const parsed = Number(raw);
            if (Number.isInteger(parsed) && parsed > 0) clubId = parsed;
          } catch {
            clubId = null;
          }
        }
        onOpenClubs(clubId);
      }
      return;
    }

    if (notification.type === 'calendar') {
      setOpen(false);
      if (isExternalHttpUrl(notification.link)) {
        window.open(notification.link, '_blank', 'noopener,noreferrer');
      } else if (onOpenCalendar) {
        onOpenCalendar();
      } else if (notification.link) {
        window.location.assign(notification.link);
      }
      return;
    }

    if (notification.link) {
      setOpen(false);
      window.location.assign(notification.link);
    }
  };

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await notificationAPI.getAll({ before: nextCursor, limit: 30 });
      const incoming = data.notifications || [];
      incoming.forEach((item) => {
        if (item.read && pendingReadRef.current.has(item.id)) pendingReadRef.current.delete(item.id);
      });
      const merged = incoming.map((item) => (
        pendingReadRef.current.has(item.id) ? { ...item, read: true } : item
      ));
      setNotifications((previous) => {
        const seen = new Set(previous.map((item) => item.id));
        return [...previous, ...merged.filter((item) => !seen.has(item.id))];
      });
      setNextCursor(data.nextCursor || null);
      setError('');
    } catch (err) {
      setError(err.message || t('notif.loadMoreError'));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    const pendingIds = notifications.filter((item) => !item.read).map((item) => item.id);
    pendingIds.forEach((id) => pendingReadRef.current.add(id));
    setNotifications((previous) => previous.map((item) => ({ ...item, read: true })));
    setUnreadCount(0);
    try {
      await notificationAPI.markAllRead();
    } catch (err) {
      pendingIds.forEach((id) => pendingReadRef.current.delete(id));
      setError(err.message || t('notif.markError'));
      load(true);
    } finally {
      setMarkingAll(false);
    }
  };

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <div className="notification-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="navbar-icon-btn notif-bell-btn"
        onClick={handleToggle}
        aria-label={unreadCount > 0 ? t('notif.ariaUnread', { count: unreadCount }) : t('notif.aria')}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('notif.aria')}
      >
        <Bell size={18} />
        {unreadCount > 0 && <span className="notif-badge">{badgeLabel}</span>}
      </button>

      {open && (
        <div className="notification-dropdown" role="menu" aria-label={t('notif.aria')}>
          <div className="notification-head">
            <strong>{t('notif.aria')}</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notification-mark-all"
                onClick={handleMarkAllRead}
                disabled={markingAll}
              >
                {markingAll ? <Loader2 size={13} className="spin" /> : <CheckCheck size={13} />}
                {t('notif.markAll')}
              </button>
            )}
          </div>

          {error && <div className="notification-message notification-error">{error}</div>}

          {loading ? (
            <div className="notification-empty"><Loader2 size={16} className="spin" /> {t('common.loading')}</div>
          ) : notifications.length === 0 ? (
            <div className="notification-empty">{t('notif.empty')}</div>
          ) : (
            <>
              <ul className="notification-list">
                {notifications.map((notification) => {
                  const count = Number(notification.count || 1);
                  return (
                    <li key={notification.id}>
                      <button
                        type="button"
                        className={`notification-item ${notification.read ? '' : 'is-unread'}`}
                        onClick={() => handleNotificationClick(notification)}
                        role="menuitem"
                      >
                        <NotificationThumb notification={notification} />
                        <span className="notification-content">
                          <span className="notification-toprow">
                            <span className="notification-title">
                              {notificationHeadline(notification)}
                            </span>
                            {!notification.read && (
                              <span className="notification-dot" aria-hidden="true" />
                            )}
                            {count > 1 && (
                              <span className="notification-count">{count}</span>
                            )}
                          </span>
                          <span className="notification-body">{notification.body}</span>
                          <span className="notification-time">
                            {formatRelativeTime(notification.created_at, t, formatDate)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {nextCursor && (
                <div style={{ padding: '0.5rem 0.85rem 0.75rem', textAlign: 'center' }}>
                  <button
                    type="button"
                    className="notification-mark-all"
                    onClick={loadMore}
                    disabled={loadingMore}
                  >
                    {loadingMore ? <Loader2 size={13} className="spin" /> : null} {t('notif.loadMore')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
