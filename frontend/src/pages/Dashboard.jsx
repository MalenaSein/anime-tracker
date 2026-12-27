import React, { useState, useEffect, useRef } from 'react';
import { Plus, PlayCircle, Upload, ListChecks } from 'lucide-react';
import { animeAPI, billingAPI } from '../services/api';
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
import AdSlot from '../components/AdSlot';
import useEntitlements from '../hooks/useEntitlements';
import { parseNavState, buildNavQuery } from '../utils/navigation';

const Dashboard = ({ user, onLogout, onUserUpdated }) => {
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
  const [showClubs, setShowClubs] = useState(false);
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
      notify('success', 'Pago recibido. Premium puede tardar unos segundos en activarse.');
      const reconcile = () => billingAPI.sync().catch(() => null).then(() => refreshEntitlements());
      reconcile();
      reconcileTimer = window.setTimeout(reconcile, 4000);
    } else if (billing === 'cancel') {
      notify('error', 'Pago cancelado.');
    } else if (billing === 'portal') {
      notify('success', 'Suscripción actualizada.');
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
    setShowClubs(false);
    setShowSearch(false);
    setShowFriends(false);
  };

  const openSocial = () => {
    setFriendsTab('amigos');
    setClubsInitialId(null);
    setShowProfile(false);
    setShowClubs(false);
    setShowStatistics(false);
    setShowSchedule(false);
    setShowSearch(false);
    setShowFriends(true);
  };

  const openFriends = () => {
    setFriendsTab('amigos');
    setClubsInitialId(null);
    setInitialChatFriendId(null);
    setShowProfile(false);
    setShowClubs(false);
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
    setShowClubs(false);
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
    setShowClubs(false);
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
      setLoadError(err.message || 'No se pudieron cargar los animes');
    } finally {
      setLoading(false);
    }
  };

  const addAnime = async (formData) => {
    try {
      const data = await animeAPI.create(formData);
      setAnimes((previous) => [...previous, data]);
      setShowAddModal(false);
      notify('success', 'Anime agregado correctamente');
      return true;
    } catch (err) {
      console.error('Error al agregar anime:', err);
      notify('error', err.message || 'No se pudo agregar el anime');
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
      notify('success', `"${data.nombre}" agregado a Viendo`);
      return true;
    } catch (err) {
      notify('error', err.message || 'No se pudo agregar el anime');
      return false;
    }
  };

  const importAnimes = async (items, options = {}) => {
    const result = await animeAPI.importMany(items, options);

    // Si se importó una lista sin portadas (por ejemplo, pegada como TSV),
    // completamos las imágenes desde imports/animes.json sin duplicar nada.
    try {
      const covers = await animeAPI.refreshCovers();
      result.coversUpdated = covers.updated;
      result.coversRemaining = covers.remaining;
    } catch (coverError) {
      console.warn('No se pudieron actualizar las portadas:', coverError.message);
    }

    await loadAnimes();
    notify(
      'success',
      `Importados: ${result.imported}${result.updated ? ` · Portadas actualizadas: ${result.updated}` : ''}${result.coversUpdated ? ` · Portadas corregidas: ${result.coversUpdated}` : ''}${result.deleted ? ` · Eliminados: ${result.deleted}` : ''}${result.skipped ? ` · Ya existían: ${result.skipped}` : ''}${result.failed ? ` · Fallidos: ${result.failed}` : ''}`
    );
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
      notify('error', err.message || 'No se pudo actualizar el anime');
      return false;
    }
  };

  const deleteAnime = async (id) => {
    try {
      await animeAPI.delete(id);
      setAnimes((previous) => previous.filter(a => a.id !== id));
      notify('success', 'Anime eliminado');
      return true;
    } catch (err) {
      console.error('Error al eliminar anime:', err);
      notify('error', err.message || 'No se pudo eliminar el anime');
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

  // Tabs configuración
  const tabs = [
    { id: 'viendo', label: 'Viendo' },
    { id: 'por_ver', label: 'Por Ver' },
    { id: 'completado', label: 'Completados' },
    { id: 'abandonado', label: 'Abandonados' },
  ];

  if (loading) {
    return (
      <div className="page-loading">
        <div className="page-loading-text">Cargando...</div>
      </div>
    );
  }

  const isListTab = !showProfile && !showStatistics && !showSchedule && !showClubs && !showSearch && !showFriends;

  return (
    <div className="page-root">
      <div className="page-content dashboard-content">
        <Navbar
          user={currentUser}
          onOpenProfile={openProfile}
          onOpenSocial={openSocial}
          onOpenClubs={() => openClubs()}
          onOpenChat={openChat}
          onOpenCalendar={openCalendar}
        />

        {loadError && (
          <div role="alert" className="dashboard-alert form-error">
            <span>{loadError}</span>
            <button type="button" onClick={loadAnimes} className="btn btn-ghost retry-btn">
              Reintentar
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

        <AdSlot slot="dashboard-top" entitlements={entitlements} />

        {/* Tabs */}
        {(isListTab || showSearch || showStatistics || ((showSchedule || showFriends) && !isMobile)) && (
          <div className={`tabs ${showSearch ? 'tabs-search' : ''} ${showStatistics ? 'tabs-statistics' : ''}`}>
            {tabs.map(tab => {
              const isActive = activeTab === tab.id && isListTab;
              return (
                <button
                  key={tab.id}
                  onClick={() => { setActiveTab(tab.id); setShowStatistics(false); setShowSchedule(false); setShowClubs(false); setShowSearch(false); setShowFriends(false); }}
                  className={`nav-tab ${isActive ? 'nav-tab-active' : ''}`}
                >
                  {tab.label} ({animes.filter(a => a.estado === tab.id).length})
                </button>
              );
            })}

            <button
              onClick={() => { setShowSearch(true); setShowStatistics(false); setShowSchedule(false); setShowClubs(false); setShowFriends(false); }}
              className={`nav-tab ${showSearch ? 'nav-tab-active' : ''}`}
            >
              Buscar
            </button>

            <button
              onClick={() => { setShowStatistics(true); setShowSchedule(false); setShowClubs(false); setShowSearch(false); setShowFriends(false); }}
              className={`nav-tab ${showStatistics && !showSchedule ? 'nav-tab-active' : ''}`}
            >
              Estadísticas
            </button>

            <button
              onClick={() => { setShowSchedule(true); setShowStatistics(false); setShowClubs(false); setShowSearch(false); setShowFriends(false); }}
              className={`nav-tab nav-tab-calendar ${showSchedule ? 'nav-tab-active' : ''}`}
            >
              Calendario
            </button>

            {!isMobile && (
              <>
                <button
                  onClick={() => { openFriends(); }}
                  className={`nav-tab ${showFriends && friendsTab === 'amigos' ? 'nav-tab-active' : ''}`}
                >
                  Amigos
                </button>

                <button
                  onClick={() => openClubs()}
                  className={`nav-tab ${showFriends && friendsTab === 'clubes' ? 'nav-tab-active' : ''}`}
                >
                  Clubes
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
                {tabs.find((tab) => tab.id === activeTab)?.label || 'Animes'}
              </span>
              <span className="mobile-list-count">
                {filteredAnimes.length} {filteredAnimes.length === 1 ? 'anime' : 'animes'}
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
                {activeTab === 'por_ver' ? 'Agregar a Por Ver' : 'Nuevo Anime'}
              </button>

              <button
                onClick={() => setShowImportModal(true)}
                className="btn btn-outline"
              >
                <Upload size={17} /> Importar lista
              </button>

              <button
                onClick={() => setShowLists(true)}
                className="btn btn-ghost"
              >
                <ListChecks size={17} /> Listas
              </button>

              {activeTab === 'viendo' && (
                <button
                  onClick={() => setShowSeasonModal(true)}
                  className="btn btn-ghost"
                >
                  <PlayCircle size={17} /> Nueva temporada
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
                <div>Portada</div>
                <div>Nombre</div>
                <div>Género</div>
                <div>{activeTab === 'viendo' ? 'Capítulos' : 'Caps vistos'}</div>
                {activeTab !== 'viendo' && activeTab !== 'por_ver' && <div>Calificación</div>}
                {activeTab === 'por_ver' && <div>Estado</div>}
                <div>Acciones</div>
              </div>

              {filteredAnimes.length === 0 ? (
                <div className="list-empty">
                  {(filters.search || '').trim()
                    ? `No se encontraron animes con ese nombre en esta categoría`
                    : (
                      <>
                        {activeTab === 'viendo' && 'No hay animes en esta categoría'}
                        {activeTab === 'por_ver' && 'No hay animes en "Por Ver". Agregá algunos para empezar.'}
                        {activeTab === 'completado' && 'No hay animes completados con estos filtros'}
                        {activeTab === 'abandonado' && 'No hay animes abandonados con estos filtros'}
                      </>
                    )}
                </div>
              ) : isMobile ? (
                <div>
                  {filteredAnimes.map(anime => (
                    <AnimeCard
                      key={anime.id} anime={anime}
                      isWatching={activeTab === 'viendo'}
                      onUpdate={updateAnime} onDelete={deleteAnime} isMobile={true}
                    />
                  ))}
                </div>
              ) : (
                filteredAnimes.map(anime => (
                  <AnimeCard
                    key={anime.id} anime={anime}
                    isWatching={activeTab === 'viendo'}
                    onUpdate={updateAnime} onDelete={deleteAnime} isMobile={false}
                  />
                ))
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
        showClubs={showFriends}
        showSearch={showSearch}
        showProfile={showProfile}
        onSelectTab={(tabId) => {
          setActiveTab(tabId);
          setShowProfile(false);
          setShowStatistics(false);
          setShowSchedule(false);
          setShowClubs(false);
          setShowSearch(false);
          setShowFriends(false);
        }}
        onShowSchedule={() => {
          setShowProfile(false);
          setShowSchedule(true);
          setShowStatistics(false);
          setShowClubs(false);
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
