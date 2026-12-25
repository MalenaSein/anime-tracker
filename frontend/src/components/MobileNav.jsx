import React, { useEffect, useState } from 'react';
import {
  BookOpen, CalendarDays, Menu, X,
  User, Settings, LogOut, Sun, Moon, Users, MessageSquare, ChevronRight
} from 'lucide-react';
import NotificationButton from './NotificationButton';
import { useTheme } from '../hooks/useTheme';

const MobileNav = ({
  user,
  isListTab,
  showStatistics,
  showSchedule,
  showClubs,
  onSelectTab,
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
          className={`mobile-nav-btn ${isListTab || showStatistics ? 'is-active' : ''}`}
          onClick={() => {
            closeSheet();
            onSelectTab('viendo');
          }}
          aria-current={isListTab || showStatistics ? 'page' : undefined}
        >
          <BookOpen size={19} />
          <span>Animes</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${sheet === 'social' || showClubs ? 'is-active' : ''}`}
          onClick={() => setSheet((current) => current === 'social' ? null : 'social')}
          aria-label="Social: amigos y clubes"
          aria-expanded={sheet === 'social'}
          aria-current={showClubs ? 'page' : undefined}
        >
          <Users size={19} />
          <span>Social</span>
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
            aria-label={sheet === 'social' ? 'Amigos y clubes' : 'Menú'}
          >
            {sheet === 'social' ? (
              <>
                <div className="mobile-sheet-head">
                  <div>
                    <div className="mobile-sheet-title">Amigos y clubes</div>
                    <div className="mobile-sheet-subtitle">Elegí qué querés abrir</div>
                  </div>
                  <button type="button" onClick={closeSheet} className="icon-btn" aria-label="Cerrar redes sociales">
                    <X size={20} />
                  </button>
                </div>

                <div className="mobile-social-options">
                  {onOpenSocial && (
                    <button
                      type="button"
                      className="mobile-social-option"
                      onClick={() => {
                        closeSheet();
                        onOpenSocial();
                      }}
                    >
                      <span className="mobile-social-option-icon"><Users size={20} /></span>
                      <span className="mobile-social-option-text">
                        <strong>Amigos</strong>
                        <small>Buscar personas, solicitudes y amistades</small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  )}

                  {onOpenClubs && (
                    <button
                      type="button"
                      className="mobile-social-option"
                      onClick={() => {
                        closeSheet();
                        onOpenClubs();
                      }}
                    >
                      <span className="mobile-social-option-icon"><MessageSquare size={20} /></span>
                      <span className="mobile-social-option-text">
                        <strong>Clubes</strong>
                        <small>Crear, unirse, publicaciones y chat grupal</small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  )}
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
