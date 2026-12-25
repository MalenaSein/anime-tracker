import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Loader2, UserPlus, Users, MessageSquare, FileText } from 'lucide-react';
import { notificationAPI } from '../services/api';

function formatRelativeTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'hace instantes';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `hace ${days} d`;
  return date.toLocaleDateString('es-AR');
}

const NotificationBell = ({ onOpenSocial, onOpenClubs }) => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState('');
  const wrapRef = useRef(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await notificationAPI.getAll();
      setNotifications(data.notifications || []);
      setUnreadCount(Number(data.unreadCount) || 0);
      setError('');
    } catch (err) {
      if (!silent) setError(err.message || 'No se pudieron cargar las notificaciones');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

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
      setNotifications((previous) => previous.map((item) => (
        item.id === notification.id ? { ...item, read: true } : item
      )));
      setUnreadCount((count) => Math.max(0, count - 1));
      notificationAPI.markRead(notification.id).catch(() => load(true));
    }

    if (notification.type === 'friend_request' || notification.type === 'friend_accepted') {
      setOpen(false);
      if (onOpenSocial) onOpenSocial('friends');
      return;
    }

    if (notification.type === 'club_post' || notification.type === 'club_chat') {
      setOpen(false);
      if (onOpenClubs) {
        let clubId = null;
        try {
          const url = new URL(notification.link || '', window.location.origin);
          const raw = url.searchParams.get('club');
          const parsed = Number(raw);
          if (Number.isInteger(parsed) && parsed > 0) clubId = parsed;
        } catch {
          clubId = null;
        }
        onOpenClubs(clubId);
      }
      return;
    }

    if (notification.link) {
      setOpen(false);
      window.location.assign(notification.link);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setNotifications((previous) => previous.map((item) => ({ ...item, read: true })));
    setUnreadCount(0);
    try {
      await notificationAPI.markAllRead();
    } catch (err) {
      setError(err.message || 'No se pudieron marcar como leídas');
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
        aria-label={unreadCount > 0 ? `Notificaciones (${unreadCount} sin leer)` : 'Notificaciones'}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Notificaciones"
      >
        <Bell size={18} />
        {unreadCount > 0 && <span className="notif-badge">{badgeLabel}</span>}
      </button>

      {open && (
        <div className="notification-dropdown" role="menu" aria-label="Notificaciones">
          <div className="notification-head">
            <strong>Notificaciones</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notification-mark-all"
                onClick={handleMarkAllRead}
                disabled={markingAll}
              >
                {markingAll ? <Loader2 size={13} className="spin" /> : <CheckCheck size={13} />}
                Marcar todas
              </button>
            )}
          </div>

          {error && <div className="notification-message notification-error">{error}</div>}

          {loading ? (
            <div className="notification-empty"><Loader2 size={16} className="spin" /> Cargando...</div>
          ) : notifications.length === 0 ? (
            <div className="notification-empty">No tenés notificaciones.</div>
          ) : (
            <ul className="notification-list">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    type="button"
                    className={`notification-item ${notification.read ? '' : 'is-unread'}`}
                    onClick={() => handleNotificationClick(notification)}
                    role="menuitem"
                  >
                    <span className="notification-icon" aria-hidden="true">
                      {notification.type === 'friend_request' ? <UserPlus size={16} />
                        : notification.type === 'club_post' ? <FileText size={16} />
                          : notification.type === 'club_chat' ? <MessageSquare size={16} />
                            : <Users size={16} />}
                    </span>
                    <span className="notification-content">
                      <span className="notification-title">{notification.title}</span>
                      <span className="notification-body">{notification.body}</span>
                      <span className="notification-time">{formatRelativeTime(notification.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
