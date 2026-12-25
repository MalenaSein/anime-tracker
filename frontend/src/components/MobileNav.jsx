import React, { useEffect, useState } from 'react';
import {
  BookOpen, BarChart3, CalendarDays, Menu, X, Check,
  User, Settings, LogOut, Sun, Moon, Users, MessageSquare
} from 'lucide-react';
import NotificationButton from './NotificationButton';
import { useTheme } from '../hooks/useTheme';

const MobileNav = ({
  user,
  tabs,
  animes,
  activeTab,
  isListTab,
  showStatistics,
  showSchedule,
  showClubs,
  onSelectTab,
  onShowStatistics,
  onShowSchedule,
  onOpenProfile,
  onOpenSocial,
  onOpenClubs,
  onLogout
}) => {
  const [sheet, setSheet] = useState(null);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    if (!sheet) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSheet(null);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [sheet]);

  const closeSheet = () => setSheet(null);

  return (
    <>
      <nav className="mobile-bottom-nav" aria-label="Navegación principal">
        <button
          type="button"
          className={`mobile-nav-btn ${isListTab ? 'is-active' : ''}`}
          onClick={() => setSheet((current) => current === 'animes' ? null : 'animes')}
          aria-expanded={sheet === 'animes'}
        >
          <BookOpen size={19} />
          <span>Animes</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${showStatistics ? 'is-active' : ''}`}
          onClick={() => {
            closeSheet();
            onShowStatistics();
          }}
          aria-current={showStatistics ? 'page' : undefined}
        >
          <BarChart3 size={19} />
          <span>Estadísticas</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${showSchedule ? 'is-active' : ''}`}
          onClick={() => {
            closeSheet();
            onShowSchedule();
          }}
          aria-current={showSchedule ? 'page' : undefined}
        >
          <CalendarDays size={19} />
          <span>Calendario</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${sheet === 'menu' ? 'is-active' : ''}`}
          onClick={() => setSheet((current) => current === 'menu' ? null : 'menu')}
          aria-expanded={sheet === 'menu'}
        >
          <Menu size={19} />
          <span>Menú</span>
        </button>
      </nav>

      {sheet && (
        <>
          <div className="mobile-sheet-overlay" onClick={closeSheet} />
          <div
            className="mobile-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={sheet === 'animes' ? 'Categorías de animes' : 'Menú'}
          >
            {sheet === 'animes' ? (
              <>
                <div className="mobile-sheet-head">
                  <div>
                    <div className="mobile-sheet-title">Animes</div>
                    <div className="mobile-sheet-subtitle">Elegí una categoría</div>
                  </div>
                  <button type="button" onClick={closeSheet} className="icon-btn" aria-label="Cerrar categorías">
                    <X size={20} />
                  </button>
                </div>

                <div className="mobile-category-list">
                  {tabs.map((tab) => {
                    const isActive = isListTab && activeTab === tab.id;
                    const count = animes.filter((anime) => anime.estado === tab.id).length;

                    return (
                      <button
                        key={tab.id}
                        type="button"
                        className={`mobile-category-btn ${isActive ? 'is-active' : ''}`}
                        onClick={() => {
                          onSelectTab(tab.id);
                          closeSheet();
                        }}
                      >
                        <span>{tab.label}</span>
                        <span className="mobile-category-meta">
                          <span className="mobile-category-count">{count}</span>
                          {isActive && <Check size={15} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="mobile-sheet-head">
                  <div className="mobile-sheet-title">Menú</div>
                  <button type="button" onClick={closeSheet} className="icon-btn" aria-label="Cerrar menú">
                    <X size={20} />
                  </button>
                </div>

                <div className="mobile-profile-card">
                  <div className="mobile-profile-avatar">
                    <User size={18} />
                  </div>
                  <div className="mobile-profile-info">
                    <div className="mobile-profile-label">Perfil</div>
                    <div className="mobile-profile-name">{user.username}</div>
                    {user.email && (
                      <div className="mobile-profile-email">{user.email}</div>
                    )}
                  </div>
                </div>

                {onOpenSocial && (
                  <button
                    type="button"
                    className="menu-item menu-item-button"
                    onClick={() => {
                      closeSheet();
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
                    className={`menu-item menu-item-button ${showClubs ? 'is-active' : ''}`}
                    onClick={() => {
                      closeSheet();
                      onOpenClubs();
                    }}
                    aria-current={showClubs ? 'page' : undefined}
                  >
                    <span className="menu-item-main">
                      <MessageSquare size={16} />
                      <span>Clubes</span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  className="menu-item menu-item-button"
                  onClick={() => {
                    closeSheet();
                    onOpenProfile();
                  }}
                >
                  <span className="menu-item-main">
                    <Settings size={16} />
                    <span>Configuración</span>
                  </span>
                </button>

                <NotificationButton />

                <div className="menu-item theme-choice-row">
                  <span className="menu-item-main">
                    {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
                    <span>Tema</span>
                  </span>
                  <div className="theme-choice" role="group" aria-label="Tema">
                    <button
                      type="button"
                      className={theme === 'light' ? 'is-active' : ''}
                      onClick={() => setTheme('light')}
                      aria-pressed={theme === 'light'}
                    >
                      <Sun size={14} /> Claro
                    </button>
                    <button
                      type="button"
                      className={theme === 'dark' ? 'is-active' : ''}
                      onClick={() => setTheme('dark')}
                      aria-pressed={theme === 'dark'}
                    >
                      <Moon size={14} /> Oscuro
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="menu-item menu-item-button menu-item-danger mobile-logout-btn"
                  onClick={() => {
                    closeSheet();
                    onLogout();
                  }}
                >
                  <span className="menu-item-main">
                    <LogOut size={16} />
                    <span>Cerrar sesión</span>
                  </span>
                </button>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
};

export default MobileNav;
