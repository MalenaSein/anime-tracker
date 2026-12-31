import React, { useState, useEffect, useRef } from 'react';
import { Plus, PlayCircle, Upload, ListChecks } from 'lucide-react';
import { animeAPI, billingAPI, streamingAPI } from '../services/api';
import AnimeCard from '../components/AnimeCard';
import AddAnimeModal from '../components/AddAnimeModal';
import ImportAnimeModal from '../components/ImportAnimeModal';
import SeasonModal from '../components/SeasonModal';
import Navbar from '../components/Navbar';
import Filters from '../components/Filters';
import Statistics from '../components/Statistics';
import ScheduleCalendar from '../components/ScheduleCalendar';
import MusicPlayer from '../components/MusicPlayer';
import MobileNav from '../components/MobileNav';
import ProfilePage from './ProfilePage';
import SettingsPage from './SettingsPage';
import FriendsPage from './FriendsPage';
import SearchAnime from '../components/SearchAnime';
import AnimeListsModal from '../components/AnimeListsModal';
import DesktopSideAd from '../components/DesktopSideAd';
import InlineAd from '../components/InlineAd';
import useEntitlements from '../hooks/useEntitlements';
import { parseNavState, buildNavQuery } from '../utils/navigation';
import { useI18n } from '../i18n';

const Dashboard = ({ user, onLogout, onUserUpdated }) => {
  const { t } = useI18n();
  const { entitlements, refresh: refreshEntitlements } = useEntitlements();
  const [initialNav] = useState(() => parseNavState(window.location.search));
  const [animes, setAnimes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [activeTab, setActiveTab] = useState(initialNav.tab);
  const [showStatistics, setShowStatistics] = useState(initialNav.section === 'statistics');
  const [showSchedule, setShowSchedule] = useState(initialNav.section === 'calendar');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showSeasonModal, setShowSeasonModal] = useState(false);
  const [showProfile, setShowProfile] = useState(initialNav.section === 'profile');
  const [showSettings, setShowSettings] = useState(false);
  const [showFriends, setShowFriends] = useState(
    initialNav.section === 'friends' || initialNav.section === 'clubs'
  );
  const [showSearch, setShowSearch] = useState(initialNav.section === 'search');
  const [showLists, setShowLists] = useState(false);
  const [clubsInitialId, setClubsInitialId] = useState(initialNav.club);
  const [initialChatFriendId, setInitialChatFriendId] = useState(initialNav.chat);
  const [friendsTab, setFriendsTab] = useState(initialNav.section === 'clubs' ? 'clubes' : 'amigos');
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [currentUser, setCurrentUser] = useState(user);
  const [filters, setFilters] = useState({ rating: '', sortBy: 'updated', search: '' });
  const [message, setMessage] = useState(null);
  const messageTimer = useRef(null);
  const metadataRefreshRunning = useRef(false);

  const notify = (type, text) => {
    setMessage({ type, text });
    clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(null), 4000);
  };

  useEffect(() => () => clearTimeout(messageTimer.current), []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billing = params.get('billing');
    if (!billing) return undefined;

    let reconcileTimer = null;
    if (billing === 'success') {
      notify('success', t('dashboard.billingSuccess'));
      const reconcile = () => billingAPI.sync().catch(() => null).then(() => refreshEntitlements());
      reconcile();
      reconcileTimer = window.setTimeout(reconcile, 4000);
    } else if (billing === 'cancel') {
      notify('error', t('dashboard.billingCancel'));
    } else if (billing === 'portal') {
      notify('success', t('dashboard.billingPortal'));
      refreshEntitlements();
    }

    params.delete('billing');
    const query = params.toString();
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    );
    return () => {
      if (reconcileTimer) window.clearTimeout(reconcileTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openProfile = () => {
    setShowProfile(true);
    setShowStatistics(false);
    setShowSchedule(false);
    setShowSearch(false);
    setShowFriends(false);
  };

  const openFriends = () => {
    setFriendsTab('amigos');
    setClubsInitialId(null);
    setInitialChatFriendId(null);
    setShowProfile(false);
    setShowStatistics(false);
    setShowSchedule(false);
    setShowSearch(false);
    setShowFriends(true);
  };

  const openChat = (friendId) => {
    openFriends();
    const id = Number(friendId);
    if (Number.isInteger(id) && id > 0) setInitialChatFriendId(id);
  };

  const openCalendar = () => {
    setShowSchedule(true);
    setShowProfile(false);
    setShowStatistics(false);
    setShowSearch(false);
    setShowFriends(false);
  };

  const closeFriends = () => {
    setShowFriends(false);
  };

  const openClubs = (clubId = null) => {
    const id = Number(clubId);
    const normalizedId = Number.isInteger(id) && id > 0 ? id : null;
    setClubsInitialId(normalizedId);
    setFriendsTab('clubes');
    setShowProfile(false);
    setShowFriends(true);
    setShowStatistics(false);
    setShowSchedule(false);
    setShowSearch(false);
  };

  // Sección canónica derivada del estado, usada para persistir la ubicación.
  const section = showProfile
    ? 'profile'
    : showFriends
      ? (friendsTab === 'clubes' ? 'clubs' : 'friends')
      : showSearch
        ? 'search'
        : showSchedule
          ? 'calendar'
          : showStatistics
            ? 'statistics'
            : 'animes';

  // Único punto que escribe la URL: refleja la navegación para poder
  // restaurarla al recargar. Usa replaceState para no llenar el historial.
  useEffect(() => {
    const query = buildNavQuery(
      { section, tab: activeTab, club: clubsInitialId, chat: initialChatFriendId },
      window.location.search
    );
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    );
  }, [section, activeTab, clubsInitialId, initialChatFriendId]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadAnimes(); }, []);

  const loadAnimes = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await animeAPI.getAll();
      if (Array.isArray(data)) setAnimes(data);
    } catch (err) {
      console.error('Error al cargar animes:', err);
      setLoadError(err.message || t('dashboard.loadError'));
    } finally {
      setLoading(false);
    }
  };

  const addAnime = async (formData) => {
    try {
      const { streaming_service_id, streaming_url, ...animeData } = formData;
      const data = await animeAPI.create(animeData);
      setAnimes((previous) => [...previous, data]);

      let streamingFailed = false;
      if (streaming_service_id) {
        try {
          await streamingAPI.set(data.id, {
            service_id: streaming_service_id,
            url: streaming_url || ''
          });
        } catch (streamingError) {
          streamingFailed = true;
          console.error('Error al guardar el streaming:', streamingError);
        }
      }

      setShowAddModal(false);
      notify(
        streamingFailed ? 'error' : 'success',
        streamingFailed ? t('addAnime.streamingError') : t('dashboard.added')
      );
      return true;
    } catch (err) {
      console.error('Error al agregar anime:', err);
      notify('error', err.message || t('dashboard.addError'));
      return false;
    }
  };

  const addFromSearch = async (item) => {
    try {
      const data = await animeAPI.create({
        nombre: item.titulo,
        estado: 'viendo',
        generos: item.generos || undefined
      });
      setAnimes((previous) => [...previous, data]);
      notify('success', t('dashboard.addedTo', { name: data.nombre }));
      return true;
    } catch (err) {
      notify('error', err.message || t('dashboard.addError'));
      return false;
    }
  };

  const importAnimes = async (items, options = {}) => {
    const result = await animeAPI.importMany(items, options);

    await loadAnimes();
    const summary = [
      t('import.summaryImported', { count: result.imported }),
      result.updated ? t('import.summaryCoversUpdated', { count: result.updated }) : '',
      result.deleted ? t('import.summaryDeleted', { count: result.deleted }) : '',
      result.skipped ? t('import.summarySkipped', { count: result.skipped }) : '',
      result.failed ? t('import.summaryFailed', { count: result.failed }) : ''
    ].filter(Boolean).join(' · ');
    notify('success', summary);

    // Si la lista importada no traía portadas/géneros/temporada, completamos
    // los metadatos en segundo plano por lotes sin bloquear el modal. Si la
    // API falla o el límite responde 429, el scheduler del backend sigue solo.
    if (!metadataRefreshRunning.current) {
      metadataRefreshRunning.current = true;
      void (async () => {
        let updated = 0;
        let previousRemaining = null;
        try {
          for (let attempt = 0; attempt < 60; attempt += 1) {
            const covers = await animeAPI.refreshCovers(10);
            const batchUpdated = covers.updated || 0;
            updated += batchUpdated;
            const remaining = Number.isFinite(covers.remaining) ? covers.remaining : 0;
            if (remaining <= 0) break;
            if (batchUpdated === 0 && (covers.failed || 0) > 0) break;
            if (previousRemaining !== null && remaining >= previousRemaining && !batchUpdated) break;
            previousRemaining = remaining;
          }
        } catch (coverError) {
          if (coverError.status === 429) {
            console.warn('Límite de actualizaciones alcanzado; el servidor continuará en segundo plano.');
          } else {
            console.warn('No se pudieron actualizar los metadatos:', coverError.message);
          }
        } finally {
          if (updated > 0) {
            await loadAnimes();
          }
          metadataRefreshRunning.current = false;
        }
      })();
    }

    return result;
  };

  const addNewSeason = async (id) => {
    const anime = animes.find(a => a.id === id);
    if (!anime) return false;
    const success = await updateAnime(id, {
      capitulos_vistos: anime.capitulos_vistos,
      estado: 'viendo',
      calificacion: 0,
      nombre: anime.nombre
    });
    if (success) setShowSeasonModal(false);
    return success;
  };

  const updateAnime = async (id, updatedData) => {
    const previousAnime = animes.find(a => a.id === id);
    // Actualización optimista: el contador de capítulos cambia al instante
    setAnimes((previous) => previous.map(a => a.id === id ? { ...a, ...updatedData } : a));
    try {
      const data = await animeAPI.update(id, updatedData);
      setAnimes((previous) => previous.map(a => a.id === id ? { ...a, ...data } : a));
      return true;
    } catch (err) {
      if (previousAnime) {
        setAnimes((previous) => previous.map(a => a.id === id ? previousAnime : a));
      }
      console.error('Error al actualizar anime:', err);
      notify('error', err.message || t('dashboard.updateError'));
      return false;
    }
  };

  const deleteAnime = async (id) => {
    try {
      await animeAPI.delete(id);
      setAnimes((previous) => previous.filter(a => a.id !== id));
      notify('success', t('dashboard.deleted'));
      return true;
    } catch (err) {
      console.error('Error al eliminar anime:', err);
      notify('error', err.message || t('dashboard.deleteError'));
      return false;
    }
  };

  const handleUserUpdated = (updatedUser) => {
    setCurrentUser(updatedUser);
    if (onUserUpdated) onUserUpdated(updatedUser);
  };

  const getFilteredAnimes = () => {
    let filtered = animes.filter(a => a.estado === activeTab);

    const searchTerm = (filters.search || '').trim().toLowerCase();
    if (searchTerm) {
      filtered = filtered.filter(a => (a.nombre || '').toLowerCase().includes(searchTerm));
    }

    if (filters.rating) {
      const exactRating = parseInt(filters.rating);
      filtered = filtered.filter(a => a.calificacion === exactRating);
    }

    switch (filters.sortBy) {
      case 'name-asc': filtered.sort((a, b) => a.nombre.localeCompare(b.nombre)); break;
      case 'name-desc': filtered.sort((a, b) => b.nombre.localeCompare(a.nombre)); break;
      case 'episodes-desc': filtered.sort((a, b) => b.capitulos_vistos - a.capitulos_vistos); break;
      case 'episodes-asc': filtered.sort((a, b) => a.capitulos_vistos - b.capitulos_vistos); break;
      case 'rating-desc': filtered.sort((a, b) => b.calificacion - a.calificacion); break;
      default: break;
    }
    return filtered;
  };

  const filteredAnimes = getFilteredAnimes();

  // Renderiza la lista intercalando un anuncio in-feed cada 8 animes (nunca
  // como último ítem). Solo cuando el usuario no es Premium.
  const AD_EVERY = 8;

  const renderAnimes = (list, mobile) => {
    const nodes = [];
    list.forEach((anime, index) => {
      nodes.push(
        <AnimeCard
          key={anime.id}
          anime={anime}
          isWatching={activeTab === 'viendo'}
          onUpdate={updateAnime}
          onDelete={deleteAnime}
          isMobile={mobile}
        />
      );
      const position = index + 1;
      if (entitlements?.adsEnabled && position % AD_EVERY === 0 && position < list.length) {
        nodes.push(<InlineAd key={`inline-ad-${anime.id}`} entitlements={entitlements} />);
      }
    });
    return nodes;
  };

  // Tabs configuración
  const tabs = [
    { id: 'viendo', label: t('dashboard.tabViendo') },
    { id: 'por_ver', label: t('dashboard.tabPorVer') },
    { id: 'completado', label: t('dashboard.tabCompletado') },
    { id: 'abandonado', label: t('dashboard.tabAbandonado') },
  ];

  if (loading) {
    return (
      <div className="page-loading">
        <div className="page-loading-text">{t('common.loading')}</div>
      </div>
    );
  }

  const isListTab = !showProfile && !showStatistics && !showSchedule && !showSearch && !showFriends;

  return (
    <div className="page-root">
      <DesktopSideAd variant="app" entitlements={entitlements} />
      <div className="page-content dashboard-content">
        <Navbar
          user={currentUser}
          onOpenProfile={openProfile}
          onOpenSocial={openFriends}
          onOpenClubs={() => openClubs()}
          onOpenChat={openChat}
          onOpenCalendar={openCalendar}
        />

        {loadError && (
          <div role="alert" className="dashboard-alert form-error">
            <span>{loadError}</span>
            <button type="button" onClick={loadAnimes} className="btn btn-ghost retry-btn">
              {t('common.retry')}
            </button>
          </div>
        )}

        {message && (
          <div
            role="status"
            className={`dashboard-alert ${message.type === 'error' ? 'form-error' : 'form-success'}`}
          >
            <span>{message.text}</span>
          </div>
        )}

        {/* Tabs */}
        {(isListTab || showSearch || showStatistics || ((showSchedule || showFriends) && !isMobile)) && (
          <div className={`tabs ${showSearch ? 'tabs-search' : ''} ${showStatistics ? 'tabs-statistics' : ''}`}>
            {tabs.map(tab => {
              const isActive = activeTab === tab.id && isListTab;
              return (
                <button
                  key={tab.id}
                  onClick={() => { setActiveTab(tab.id); setShowStatistics(false); setShowSchedule(false); setShowSearch(false); setShowFriends(false); }}
                  className={`nav-tab ${isActive ? 'nav-tab-active' : ''}`}
                >
                  {tab.label} ({animes.filter(a => a.estado === tab.id).length})
                </button>
              );
            })}

            <button
              onClick={() => { setShowSearch(true); setShowStatistics(false); setShowSchedule(false); setShowFriends(false); }}
              className={`nav-tab ${showSearch ? 'nav-tab-active' : ''}`}
            >
              {t('dashboard.news')}
            </button>

            <button
              onClick={() => { setShowStatistics(true); setShowSchedule(false); setShowSearch(false); setShowFriends(false); }}
              className={`nav-tab ${showStatistics && !showSchedule ? 'nav-tab-active' : ''}`}
            >
              {t('dashboard.statistics')}
            </button>

            <button
              onClick={() => { setShowSchedule(true); setShowStatistics(false); setShowSearch(false); setShowFriends(false); }}
              className={`nav-tab nav-tab-calendar ${showSchedule ? 'nav-tab-active' : ''}`}
            >
              {t('dashboard.calendar')}
            </button>

            {!isMobile && (
              <>
                <button
                  onClick={() => { openFriends(); }}
                  className={`nav-tab ${showFriends && friendsTab === 'amigos' ? 'nav-tab-active' : ''}`}
                >
                  {t('dashboard.friends')}
                </button>

                <button
                  onClick={() => openClubs()}
                  className={`nav-tab ${showFriends && friendsTab === 'clubes' ? 'nav-tab-active' : ''}`}
                >
                  {t('dashboard.clubs')}
                </button>
              </>
            )}
          </div>
        )}

        {/* Contenido */}
        {showProfile ? (
          <ProfilePage
            user={currentUser}
            onOpenSettings={() => setShowSettings(true)}
            onLogout={onLogout}
            onProfileUpdated={handleUserUpdated}
            onBack={() => setShowProfile(false)}
          />
        ) : showFriends ? (
          <FriendsPage
            user={currentUser}
            onBack={closeFriends}
            onOpenClubs={openClubs}
            initialTab={friendsTab}
            initialClubId={clubsInitialId}
            initialChatFriendId={initialChatFriendId}
          />
        ) : showSearch ? (
          <SearchAnime onAdd={addFromSearch} />
        ) : showSchedule ? (
          <ScheduleCalendar animes={animes} />
        ) : showStatistics ? (
          <Statistics animes={animes} />
        ) : (
          <>
            <div className="mobile-list-heading">
              <span className="mobile-list-title">
                {tabs.find((tab) => tab.id === activeTab)?.label || t('dashboard.animes')}
              </span>
              <span className="mobile-list-count">
                {t('dashboard.animeCount', { count: filteredAnimes.length })}
              </span>
            </div>

            <Filters filters={filters} setFilters={setFilters} isMobile={isMobile} />

            {/* Botones de acción */}
            <div className="dashboard-actions">
              <button
                onClick={() => setShowAddModal(true)}
                className="btn btn-primary"
              >
                <Plus size={17} />
                {activeTab === 'por_ver' ? t('dashboard.addToPending') : t('dashboard.newAnime')}
              </button>

              <button
                onClick={() => setShowImportModal(true)}
                className="btn btn-outline"
              >
                <Upload size={17} /> {t('dashboard.importList')}
              </button>

              <button
                onClick={() => setShowLists(true)}
                className="btn btn-ghost"
              >
                <ListChecks size={17} /> {t('dashboard.lists')}
              </button>

              {activeTab === 'viendo' && (
                <button
                  onClick={() => setShowSeasonModal(true)}
                  className="btn btn-ghost"
                >
                  <PlayCircle size={17} /> {t('dashboard.newSeason')}
                </button>
              )}
            </div>

            <div className="list-container">
              <div
                className="list-header hide-mobile"
                style={{
                  gridTemplateColumns: activeTab === 'viendo'
                    ? '80px 1fr 150px 150px 100px'
                    : '80px 1fr 150px 150px 140px 100px'
                }}
              >
                <div>{t('dashboard.colCover')}</div>
                <div>{t('dashboard.colName')}</div>
                <div>{t('dashboard.colGenre')}</div>
                <div>{activeTab === 'viendo' ? t('dashboard.colChapters') : t('dashboard.colCapsWatched')}</div>
                {activeTab !== 'viendo' && activeTab !== 'por_ver' && <div>{t('dashboard.colRating')}</div>}
                {activeTab === 'por_ver' && <div>{t('dashboard.colStatus')}</div>}
                <div>{t('dashboard.colActions')}</div>
              </div>

              {filteredAnimes.length === 0 ? (
                <div className="list-empty">
                  {(filters.search || '').trim()
                    ? t('dashboard.emptySearch')
                    : (
                      <>
                        {activeTab === 'viendo' && t('dashboard.emptyViendo')}
                        {activeTab === 'por_ver' && t('dashboard.emptyPorVer')}
                        {activeTab === 'completado' && t('dashboard.emptyCompletado')}
                        {activeTab === 'abandonado' && t('dashboard.emptyAbandonado')}
                      </>
                    )}
                </div>
              ) : isMobile ? (
                <div>{renderAnimes(filteredAnimes, true)}</div>
              ) : (
                renderAnimes(filteredAnimes, false)
              )}
            </div>
          </>
        )}

        {/* Modales */}
        <AddAnimeModal
          show={showAddModal}
          onClose={() => setShowAddModal(false)}
          onAdd={(formData) => addAnime({ ...formData, estado: activeTab === 'por_ver' ? 'por_ver' : 'viendo' })}
        />

        <ImportAnimeModal
          show={showImportModal}
          onClose={() => setShowImportModal(false)}
          onImport={importAnimes}
        />

        <SeasonModal
          show={showSeasonModal}
          onClose={() => setShowSeasonModal(false)}
          animes={animes}
          onSelect={addNewSeason}
        />

        <AnimeListsModal
          show={showLists}
          animes={animes}
          onClose={() => setShowLists(false)}
        />

        <SettingsPage
          show={showSettings}
          user={currentUser}
          onClose={() => setShowSettings(false)}
          onAccountDeleted={() => {
            setShowSettings(false);
            onLogout();
          }}
        />
      </div>

      <MobileNav
        user={currentUser}
        isListTab={isListTab}
        showStatistics={showStatistics}
        showSchedule={showSchedule}
        showSocial={showFriends}
        showSearch={showSearch}
        showProfile={showProfile}
        onSelectTab={(tabId) => {
          setActiveTab(tabId);
          setShowProfile(false);
          setShowStatistics(false);
          setShowSchedule(false);
          setShowSearch(false);
          setShowFriends(false);
        }}
        onShowSchedule={() => {
          setShowProfile(false);
          setShowSchedule(true);
          setShowStatistics(false);
          setShowSearch(false);
          setShowFriends(false);
        }}
        onOpenProfile={openProfile}
        onOpenFriends={openFriends}
      />

      <MusicPlayer />
    </div>
  );
};

export default Dashboard;
