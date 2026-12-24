import React, { useState } from 'react';
import { User, LogOut, Menu, X, Settings } from 'lucide-react';
import ProfileModal from './ProfileModal';
import NotificationButton from './NotificationButton';
import ThemeToggle from './ThemeToggle';

const Navbar = ({ user, onLogout, onUserUpdated }) => {
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const handleAccountDeleted = () => {
    setShowProfile(false);
    onLogout();
  };

  return (
    <>
      <div className="navbar">
        <div className="navbar-brand">
          <span className="navbar-mark" aria-hidden="true" />
          <div>
            <h1 className="navbar-title">Anime Tracker</h1>
            <p className="navbar-subtitle hide-mobile">Gestioná tu colección de anime</p>
          </div>
        </div>

        <div className="navbar-actions hide-mobile">
          <div className="user-pill">
            <User size={16} />
            <span>{user.username}</span>
          </div>
          <NotificationButton isMobile={false} />
          <ThemeToggle />
          <button onClick={() => setShowProfile(true)} className="btn btn-ghost">
            <Settings size={15} /> Perfil
          </button>
          <button onClick={onLogout} className="btn btn-danger navbar-logout">
            <LogOut size={15} /> Salir
          </button>
        </div>

        <button
          onClick={() => setShowMobileMenu(true)}
          className="navbar-icon-btn hide-desktop"
          aria-label="Abrir menú"
        >
          <Menu size={20} />
        </button>
      </div>

      {showMobileMenu && (
        <>
          <div className="mobile-overlay" onClick={() => setShowMobileMenu(false)} />
          <div className="mobile-menu">
            <div className="mobile-menu-head">
              <h2>Menú</h2>
              <div className="mobile-menu-head-actions">
                <ThemeToggle />
                <button
                  onClick={() => setShowMobileMenu(false)}
                  className="icon-btn"
                  aria-label="Cerrar menú"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="mobile-menu-user">
              <User size={18} />
              <div>
                <div className="mobile-menu-user-label">Usuario</div>
                <div className="mobile-menu-username">{user.username}</div>
              </div>
            </div>

            <button
              onClick={() => { setShowMobileMenu(false); setShowProfile(true); }}
              className="btn btn-ghost"
            >
              <Settings size={16} /> Editar perfil
            </button>

            <div>
              <NotificationButton isMobile={false} />
            </div>

            <button
              onClick={() => { setShowMobileMenu(false); onLogout(); }}
              className="btn btn-danger"
            >
              <LogOut size={16} /> Cerrar sesión
            </button>
          </div>
        </>
      )}

      <ProfileModal
        show={showProfile}
        user={user}
        onClose={() => setShowProfile(false)}
        onUsernameChanged={(updatedUser) => {
          if (onUserUpdated) onUserUpdated(updatedUser);
        }}
        onAccountDeleted={handleAccountDeleted}
      />
    </>
  );
};

export default Navbar;
