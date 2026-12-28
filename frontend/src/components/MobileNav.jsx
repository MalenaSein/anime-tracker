import React from 'react';
import { BookOpen, CalendarDays, User, Users } from 'lucide-react';
import { useI18n } from '../i18n';

const MobileNav = ({
  user,
  isListTab,
  showStatistics,
  showSchedule,
  showSocial,
  showSearch,
  showProfile,
  onSelectTab,
  onShowSchedule,
  onOpenProfile,
  onOpenFriends
}) => {
  const { t } = useI18n();
  const avatarUrl = user?.avatarUrl || '';

  return (
    <nav className="mobile-bottom-nav" aria-label={t('nav.mainLabel')}>
      <button
        type="button"
        className={`mobile-nav-btn ${isListTab || showStatistics || showSearch ? 'is-active' : ''}`}
        onClick={() => onSelectTab('viendo')}
        aria-current={isListTab || showStatistics || showSearch ? 'page' : undefined}
      >
        <BookOpen size={19} />
        <span>{t('nav.animes')}</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn ${showSocial ? 'is-active' : ''}`}
        onClick={onOpenFriends}
        aria-label={t('nav.socialLabel')}
        aria-current={showSocial ? 'page' : undefined}
      >
        <Users size={19} />
        <span>{t('nav.social')}</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn ${showSchedule ? 'is-active' : ''}`}
        onClick={onShowSchedule}
        aria-current={showSchedule ? 'page' : undefined}
      >
        <CalendarDays size={19} />
        <span>{t('nav.calendar')}</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn mobile-nav-profile ${showProfile ? 'is-active' : ''}`}
        onClick={onOpenProfile}
        aria-label={t('nav.profile')}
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
        <span>{t('nav.profile')}</span>
      </button>
    </nav>
  );
};

export default MobileNav;
