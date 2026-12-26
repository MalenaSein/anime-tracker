import React, { useEffect, useRef, useState } from 'react';
import { User, LogOut, Settings, Users, MessageSquare } from 'lucide-react';
import NotificationButton from './NotificationButton';
import NotificationBell from './NotificationBell';
import ThemeToggle from './ThemeToggle';

const Navbar = ({ user, onLogout, onOpenProfile, onOpenSettings, onOpenSocial, onOpenClubs }) => {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef(null);

  useEffect(() => {
    if (!showUserMenu) return;

    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowUserMenu(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showUserMenu]);

  const closeMenu = () => setShowUserMenu(false);

  return (
    <div className="navbar">
      <div className="navbar-brand">
        <span className="navbar-mark" aria-hidden="true" />
        <div>
          <h1 className="navbar-title">Anime Tracker</h1>
          <p className="navbar-subtitle hide-mobile">Gestioná tu colección de anime</p>
        </div>
      </div>

      <div className="navbar-actions">
        {onOpenSocial && (
          <button
            type="button"
            className="navbar-icon-btn"
            aria-label="Amigos"
            title="Amigos"
            onClick={onOpenSocial}
          >
            <Users size={18} />
          </button>
        )}

        {onOpenClubs && (
          <button
            type="button"
            className="navbar-icon-btn"
            aria-label="Clubes"
            title="Clubes"
            onClick={onOpenClubs}
          >
            <MessageSquare size={18} />
          </button>
        )}

        <NotificationBell onOpenSocial={onOpenSocial} onOpenClubs={onOpenClubs} />

        <ThemeToggle />

        <div className="user-menu-wrap" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setShowUserMenu((open) => !open)}
            className="navbar-icon-btn"
            aria-label="Menú de usuario"
            aria-haspopup="menu"
            aria-expanded={showUserMenu}
            style={{ position: 'relative', overflow: 'hidden' }}
          >
            <User size={18} />
            {user.avatarUrl && (
              <img
                src={user.avatarUrl}
                alt=""
                style={{
                  position: 'absolute', inset: 0, width: '100%', height: '100%',
                  objectFit: 'cover', borderRadius: 'inherit'
                }}
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
              />
            )}
          </button>

          {showUserMenu && (
            <div className="user-dropdown" role="menu">
              <div className="user-dropdown-head">
                <div className="user-dropdown-avatar" style={{ overflow: 'hidden', position: 'relative' }}>
                  <User size={17} />
                  {user.avatarUrl && (
                    <img
                      src={user.avatarUrl}
                      alt=""
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(event) => { event.currentTarget.style.display = 'none'; }}
                    />
                  )}
                </div>
                <div className="user-dropdown-user">
                  <div className="user-dropdown-label">Perfil</div>
                  <div className="user-dropdown-name">{user.username}</div>
                  {user.email && (
                    <div className="user-dropdown-email">{user.email}</div>
                  )}
                </div>
              </div>

              <NotificationButton />

              {onOpenSocial && (
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item menu-item-button"
                  onClick={() => {
                    closeMenu();
                    onOpenSocial();
                  }}
                >
                  <span className="menu-item-main">
                    <Users size={16} />
                    <span>Amigos</span>
                  </span>
                </button>
              )}

              {onOpenClubs && (
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item menu-item-button"
                  onClick={() => {
                    closeMenu();
                    onOpenClubs();
                  }}
                >
                  <span className="menu-item-main">
                    <MessageSquare size={16} />
                    <span>Clubes</span>
                  </span>
                </button>
              )}

              {onOpenProfile && (
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item menu-item-button"
                  onClick={() => {
                    closeMenu();
                    onOpenProfile();
                  }}
                >
                  <span className="menu-item-main">
                    <User size={16} />
                    <span>Mi perfil</span>
                  </span>
                </button>
              )}

              {onOpenSettings && (
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item menu-item-button"
                  onClick={() => {
                    closeMenu();
                    onOpenSettings();
                  }}
                >
                  <span className="menu-item-main">
                    <Settings size={16} />
                    <span>Configuración</span>
                  </span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                className="menu-item menu-item-button menu-item-danger"
                onClick={() => {
                  closeMenu();
                  onLogout();
                }}
              >
                <span className="menu-item-main">
                  <LogOut size={16} />
                  <span>Cerrar sesión</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Navbar;
