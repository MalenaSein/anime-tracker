import React from 'react';
import { User } from 'lucide-react';
import NotificationBell from './NotificationBell';
import { useI18n } from '../i18n';

const Navbar = ({ user, onOpenProfile, onOpenSocial, onOpenClubs, onOpenChat, onOpenCalendar }) => {
  const { t } = useI18n();
  return (
    <div className="navbar">
      <div className="navbar-brand">
        <span className="navbar-mark" aria-hidden="true" />
        <div>
          <h1 className="navbar-title">{t('app.name')}</h1>
          <p className="navbar-subtitle hide-mobile">{t('app.tagline')}</p>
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
          aria-label={t('navbar.profile')}
          title={t('navbar.profile')}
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
