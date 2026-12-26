import React from 'react';
import { BookOpen, CalendarDays, User, Users } from 'lucide-react';

const MobileNav = ({
  user,
  isListTab,
  showStatistics,
  showSchedule,
  showClubs,
  showSearch,
  showProfile,
  onSelectTab,
  onShowSchedule,
  onOpenProfile,
  onOpenFriends
}) => {
  const avatarUrl = user?.avatarUrl || '';

  return (
    <nav className="mobile-bottom-nav" aria-label="Navegación principal">
      <button
        type="button"
        className={`mobile-nav-btn ${isListTab || showStatistics || showSearch ? 'is-active' : ''}`}
        onClick={() => onSelectTab('viendo')}
        aria-current={isListTab || showStatistics || showSearch ? 'page' : undefined}
      >
        <BookOpen size={19} />
        <span>Animes</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn ${showClubs ? 'is-active' : ''}`}
        onClick={onOpenFriends}
        aria-label="Social: amigos"
        aria-current={showClubs ? 'page' : undefined}
      >
        <Users size={19} />
        <span>Social</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn ${showSchedule ? 'is-active' : ''}`}
        onClick={onShowSchedule}
        aria-current={showSchedule ? 'page' : undefined}
      >
        <CalendarDays size={19} />
        <span>Calendario</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn mobile-nav-profile ${showProfile ? 'is-active' : ''}`}
        onClick={onOpenProfile}
        aria-label="Perfil"
        aria-current={showProfile ? 'page' : undefined}
      >
        <span className="mobile-nav-avatar" aria-hidden="true">
          <User size={18} />
          {avatarUrl && (
            <img
              src={avatarUrl}
              alt=""
              onError={(event) => { event.currentTarget.style.display = 'none'; }}
            />
          )}
        </span>
        <span>Perfil</span>
      </button>
    </nav>
  );
};

export default MobileNav;
