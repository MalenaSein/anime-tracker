import React from 'react';
import { User } from 'lucide-react';
import NotificationBell from './NotificationBell';

const Navbar = ({ user, onOpenProfile, onOpenSocial, onOpenClubs, onOpenChat, onOpenCalendar }) => {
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
        <NotificationBell
          onOpenSocial={onOpenSocial}
          onOpenClubs={onOpenClubs}
          onOpenChat={onOpenChat}
          onOpenCalendar={onOpenCalendar}
        />

        <button
          type="button"
          onClick={onOpenProfile}
          className="navbar-icon-btn"
          aria-label="Mi perfil"
          title="Mi perfil"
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
      </div>
    </div>
  );
};

export default Navbar;
