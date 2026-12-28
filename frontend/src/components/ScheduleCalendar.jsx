import React, { useState, useEffect } from 'react';
import { Bell, BellOff, Plus, X, Clock, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Edit2 } from 'lucide-react';
import { scheduleAPI } from '../services/api';
import { readStoredDay, writeStoredDay } from '../utils/navigation';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const getDayNames = (t) => t('schedule.dayNames');
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = ['00', '15', '30', '45'];

// Índice de hoy en el arreglo DAYS (0 = Lunes). Usa la fecha local del
// dispositivo, así que respeta la zona horaria del usuario.
const getTodayIndex = () => (new Date().getDay() + 6) % 7;

const createStyles = (isMobile) => ({
  container: {
    background: 'var(--surface)',
    borderRadius: isMobile ? '0.5rem' : '1rem',
    padding: isMobile ? '1rem' : '2rem',
    border: '1px solid var(--border)',
    boxShadow: 'var(--shadow-md)'
  },
  header: {
    marginBottom: isMobile ? '1.5rem' : '2rem',
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
    color: 'var(--text-strong)',
    flexWrap: 'wrap'
  },
  title: {
    fontSize: isMobile ? '1.5rem' : '2rem',
    fontWeight: '700',
    margin: 0,
    color: 'var(--text-strong)'
  },
  subtitle: {
    color: 'var(--text-muted)',
    fontSize: isMobile ? '0.85rem' : '0.95rem',
    marginTop: '0.5rem'
  },
  // VERSIÓN MÓVIL - DÍA POR DÍA
  mobileContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem'
  },
  daySelector: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: 'var(--sunken)',
    borderRadius: '0.75rem',
    padding: '1rem',
    border: '1px solid var(--border)'
  },
  navButton: {
    background: 'var(--surface-2)',
    border: '1px solid var(--border)',
    borderRadius: '0.5rem',
    padding: '0.5rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    color: 'var(--text)',
    transition: 'background-color 0.2s'
  },
  dayTitle: {
    fontSize: '1.25rem',
    fontWeight: '700',
    color: 'var(--text-strong)'
  },
  dayTitleGroup: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.25rem'
  },
  todayBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    background: 'var(--primary-soft)',
    color: 'var(--primary)',
    border: '1px solid var(--primary)',
    borderRadius: '1rem',
    padding: '0.1rem 0.5rem',
    fontSize: '0.65rem',
    fontWeight: '700',
    letterSpacing: '0.05em',
    textTransform: 'uppercase'
  },
  hoursList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem'
  },
  hourCard: {
    background: 'var(--sunken)',
    borderRadius: '0.5rem',
    border: '1px solid var(--border)',
    padding: '0.75rem',
    cursor: 'pointer',
    transition: 'all 0.2s'
  },
  hourCardEmpty: {
    borderStyle: 'dashed',
    borderColor: 'var(--border-strong)'
  },
  hourHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '0.5rem'
  },
  hourLabel: {
    fontSize: '1rem',
    fontWeight: '600',
    color: 'var(--text-muted)',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem'
  },
  addButtonMobile: {
    background: 'var(--primary)',
    color: 'var(--on-primary)',
    border: 'none',
    borderRadius: '0.375rem',
    padding: '0.375rem 0.75rem',
    fontSize: '0.8rem',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '0.25rem',
    transition: 'background-color 0.2s'
  },
  schedulesList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem'
  },
  // VERSIÓN DESKTOP
  calendarWrapper: {
    background: 'var(--sunken)',
    borderRadius: '0.75rem',
    overflow: 'hidden',
    border: '1px solid var(--border)',
    overflowX: 'auto'
  },
  calendarGrid: {
    display: 'grid',
    gridTemplateColumns: '80px repeat(7, minmax(0, 1fr))',
    fontSize: '0.85rem',
    minWidth: '900px',
    tableLayout: 'fixed',
    width: '100%'
  },
  headerCell: {
    padding: '1rem 0.5rem',
    textAlign: 'center',
    fontWeight: '700',
    background: 'var(--primary)',
    color: 'var(--on-primary)',
    fontSize: '0.9rem',
    borderRight: '1px solid rgba(255, 255, 255, 0.1)'
  },
  hourLabelDesktop: {
    padding: '0.75rem',
    textAlign: 'center',
    fontWeight: '600',
    background: 'var(--surface)',
    color: 'var(--text-muted)',
    borderBottom: '1px solid var(--border)',
    fontSize: '0.85rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.25rem'
  },
  cell: {
    minHeight: '70px',
    padding: '0.5rem',
    borderBottom: '1px solid var(--border)',
    borderRight: '1px solid var(--border)',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    position: 'relative',
    background: 'var(--sunken)',
    overflow: 'hidden',
    minWidth: 0
  },
  cellHover: {
    background: 'var(--surface)',
    transform: 'scale(1.02)',
    zIndex: 1,
    boxShadow: 'var(--shadow-md)'
  },
  scheduleItem: {
    background: 'var(--primary)',
    color: 'var(--on-primary)',
    padding: '0.5rem',
    borderRadius: '0.5rem',
    fontSize: '0.75rem',
    marginBottom: '0.25rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.25rem',
    boxShadow: 'var(--shadow-md)',
    fontWeight: '600',
    transition: 'all 0.2s ease',
    minWidth: 0,
    overflow: 'hidden'
  },
  scheduleItemHover: {
    transform: 'translateY(-2px)',
    boxShadow: 'var(--shadow-md)'
  },
  scheduleTime: {
    fontSize: '0.7rem',
    opacity: 0.9,
    marginTop: '0.15rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.25rem'
  },
  animeName: {
    flex: 1,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: '0.8rem'
  },
  deleteButton: {
    background: 'rgba(255, 255, 255, 0.2)',
    border: 'none',
    borderRadius: '0.25rem',
    padding: '0.25rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s ease',
    color: 'var(--on-primary)'
  },
  deleteButtonHover: {
    background: 'var(--danger)',
    transform: 'scale(1.1)'
  },
  addButton: {
    background: 'rgba(var(--primary-rgb), 0.1)',
    border: '2px dashed var(--primary)',
    color: 'var(--primary)',
    padding: '0.5rem',
    borderRadius: '0.5rem',
    fontSize: '0.75rem',
    fontWeight: '600',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.25rem',
    transition: 'all 0.2s ease',
    cursor: 'pointer'
  },
  // MODAL
  modal: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    padding: isMobile ? '1rem' : '0'
  },
  modalContent: {
    background: 'var(--surface)',
    borderRadius: '0.75rem',
    padding: isMobile ? '1.25rem' : '2rem',
    maxWidth: isMobile ? '100%' : '28rem',
    width: '100%',
    maxHeight: isMobile ? '90vh' : 'auto',
    overflowY: 'auto'
  },
  modalHeader: {
    marginBottom: '1.5rem'
  },
  modalTitle: {
    fontSize: isMobile ? '1.25rem' : '1.5rem',
    fontWeight: '700',
    color: 'var(--text-strong)',
    margin: 0
  },
  modalSubtitle: {
    color: 'var(--text-subtle)',
    fontSize: isMobile ? '0.8rem' : '0.9rem',
    marginTop: '0.5rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    flexWrap: 'wrap'
  },
  notificationBadge: {
    background: 'var(--info-bg)',
    color: 'var(--info)',
    padding: '0.25rem 0.75rem',
    borderRadius: '1rem',
    fontSize: '0.75rem',
    fontWeight: '600',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
    marginTop: '0.25rem'
  },
  formGroup: {
    marginBottom: '1.5rem'
  },
  label: {
    display: 'block',
    fontSize: '0.875rem',
    fontWeight: '600',
    color: 'var(--text-muted)',
    marginBottom: '0.5rem'
  },
  select: {
    width: '100%',
    padding: isMobile ? '0.625rem' : '0.75rem',
    border: '2px solid var(--border-strong)',
    borderRadius: '0.5rem',
    fontSize: isMobile ? '0.9rem' : '1rem',
    transition: 'all 0.2s',
    background: 'var(--surface)',
    color: 'var(--text)'
  },
  selectFocus: {
    borderColor: 'var(--primary)',
    outline: 'none',
    boxShadow: 'var(--shadow-md)'
  },
  buttonGroup: {
    display: 'flex',
    gap: '0.75rem',
    marginTop: '2rem',
    flexDirection: isMobile ? 'column' : 'row'
  },
  button: {
    flex: 1,
    padding: isMobile ? '0.875rem' : '0.75rem 1.5rem',
    borderRadius: '0.5rem',
    fontSize: isMobile ? '0.95rem' : '0.9rem',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s',
    border: 'none',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem'
  },
  primaryButton: {
    background: 'var(--primary)',
    color: 'var(--on-primary)'
  },
  primaryButtonHover: {
    background: 'var(--primary-hover)',
    transform: 'translateY(-2px)',
    boxShadow: 'var(--shadow-md)'
  },
  secondaryButton: {
    background: 'var(--surface-2)',
    color: 'var(--text)'
  },
  secondaryButtonHover: {
    background: 'var(--border-strong)'
  },
  hint: {
    fontSize: '0.75rem',
    color: 'var(--text-subtle)',
    marginTop: '1rem',
    textAlign: 'center'
  }
});

const ScheduleItemComponent = ({ schedule, anime, onDelete, onToggle, onEdit, styles }) => {
  const { t } = useI18n();
  const [isHovered, setIsHovered] = useState(false);
  const [isDeleteHovered, setIsDeleteHovered] = useState(false);

  const timeStr = `${schedule.hour.toString().padStart(2, '0')}:${(schedule.minute || 0).toString().padStart(2, '0')}`;

  return (
    <div
      style={{
        ...styles.scheduleItem,
        ...(isHovered ? styles.scheduleItemHover : {})
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <div style={styles.animeName} title={anime?.nombre}>
          {anime?.nombre || t('schedule.unknownAnime')}
        </div>
        <div style={styles.scheduleTime}>
          <Clock size={10} />
          {timeStr}
        </div>
      </div>
      <button
        title={schedule.notification_enabled ? t('schedule.disableNotification') : t('schedule.enableNotification')}
        aria-label={schedule.notification_enabled ? t('schedule.disableNotification') : t('schedule.enableNotification')}
        style={styles.deleteButton}
        onClick={(e) => {
          e.stopPropagation();
          onToggle(schedule);
        }}
      >
        {schedule.notification_enabled ? <Bell size={12} /> : <BellOff size={12} />}
      </button>
      <button
        title={t('schedule.editSchedule')}
        aria-label={t('schedule.editSchedule')}
        style={styles.deleteButton}
        onClick={(e) => {
          e.stopPropagation();
          onEdit(schedule);
        }}
      >
        <Edit2 size={12} />
      </button>
      <button
        title={t('schedule.deleteSchedule')}
        aria-label={t('schedule.deleteSchedule')}
        style={{
          ...styles.deleteButton,
          ...(isDeleteHovered ? styles.deleteButtonHover : {})
        }}
        onClick={(e) => {
          e.stopPropagation();
          onDelete(schedule.id);
        }}
        onMouseEnter={() => setIsDeleteHovered(true)}
        onMouseLeave={() => setIsDeleteHovered(false)}
      >
        <X size={12} />
      </button>
    </div>
  );
};

// COMPONENTE MÓVIL
const MobileCalendar = ({
  styles, animes, selectedDay, navigateDay, getSchedulesForCell, openAddModal, onDelete, onToggle, onEdit
}) => {
  const { t } = useI18n();
  const DAYS = getDayNames(t);
  const isToday = selectedDay === getTodayIndex();

  return (
    <div style={styles.mobileContainer}>
      <div style={styles.daySelector}>
        <button
          onClick={() => navigateDay(-1)}
          style={styles.navButton}
          aria-label={t('schedule.prevDay')}
          onMouseOver={(e) => e.target.style.background = 'var(--border-strong)'}
          onMouseOut={(e) => e.target.style.background = 'var(--border)'}
        >
          <ChevronLeft size={24} />
        </button>
        <div style={styles.dayTitleGroup}>
          <div style={styles.dayTitle}>{DAYS[selectedDay]}</div>
          {isToday && <span style={styles.todayBadge}>{t('schedule.today')}</span>}
        </div>
        <button
          onClick={() => navigateDay(1)}
          style={styles.navButton}
          aria-label={t('schedule.nextDay')}
          onMouseOver={(e) => e.target.style.background = 'var(--border-strong)'}
          onMouseOut={(e) => e.target.style.background = 'var(--border)'}
        >
          <ChevronRight size={24} />
        </button>
      </div>

      <div style={styles.hoursList}>
        {HOURS.map(hour => {
          const cellSchedules = getSchedulesForCell(selectedDay, hour);
          const hasSchedules = cellSchedules.length > 0;

          return (
            <div
              key={hour}
              role="button"
              tabIndex={0}
              aria-label={t('schedule.addScheduleAt', { day: DAYS[selectedDay], time: `${hour.toString().padStart(2, '0')}:00` })}
              style={{
                ...styles.hourCard,
                ...(hasSchedules ? {} : styles.hourCardEmpty)
              }}
              onClick={() => openAddModal(selectedDay, hour)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openAddModal(selectedDay, hour);
                }
              }}
            >
              <div style={styles.hourHeader}>
                <div style={styles.hourLabel}>
                  <Clock size={16} />
                  {hour.toString().padStart(2, '0')}:00
                </div>
                {!hasSchedules && (
                  <button
                    style={styles.addButtonMobile}
                    onMouseOver={(e) => e.target.style.background = 'var(--primary-hover)'}
                    onMouseOut={(e) => e.target.style.background = 'var(--primary)'}
                    onClick={(e) => {
                      e.stopPropagation();
                      openAddModal(selectedDay, hour);
                    }}
                  >
                    <Plus size={14} /> {t('schedule.add')}
                  </button>
                )}
              </div>

              {hasSchedules && (
                <div style={styles.schedulesList}>
                  {cellSchedules.map((schedule) => {
                    const anime = animes.find(a => a.id === schedule.anime_id);
                    return (
                      <ScheduleItemComponent
                        key={schedule.id}
                        schedule={schedule}
                        anime={anime}
                        onDelete={onDelete}
                        onToggle={onToggle}
                        onEdit={onEdit}
                        styles={styles}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const CellContent = ({ dayIndex, hour, styles, getSchedulesForCell, openAddModal, animes, onDelete, onToggle, onEdit }) => {
  const { t } = useI18n();
  const DAYS = getDayNames(t);
  const [isHovered, setIsHovered] = useState(false);
  const cellSchedules = getSchedulesForCell(dayIndex, hour);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={t('schedule.addScheduleAt', { day: DAYS[dayIndex], time: `${hour.toString().padStart(2, '0')}:00` })}
      style={{
        ...styles.cell,
        ...(isHovered ? styles.cellHover : {})
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => openAddModal(dayIndex, hour)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openAddModal(dayIndex, hour);
        }
      }}
    >
      {cellSchedules.map((schedule) => {
        const anime = animes.find(a => a.id === schedule.anime_id);
        return (
          <ScheduleItemComponent
            key={schedule.id}
            schedule={schedule}
            anime={anime}
            onDelete={onDelete}
            onToggle={onToggle}
            onEdit={onEdit}
            styles={styles}
          />
        );
      })}

      {isHovered && cellSchedules.length === 0 && (
        <button style={styles.addButton}>
          <Plus size={14} />
          {t('schedule.add')}
        </button>
      )}
    </div>
  );
};

// COMPONENTE DESKTOP
const DesktopCalendar = ({ styles, animes, getSchedulesForCell, openAddModal, onDelete, onToggle, onEdit }) => {
  const { t } = useI18n();
  const DAYS = getDayNames(t);
  return (
    <div style={styles.calendarWrapper}>
      <div style={styles.calendarGrid}>
        <div style={styles.headerCell}>{t('schedule.hour')}</div>
        {DAYS.map((day, index) => (
          <div key={index} style={styles.headerCell}>
            {day}
          </div>
        ))}

        {HOURS.map(hour => (
          <React.Fragment key={hour}>
            <div style={styles.hourLabelDesktop}>
              <Clock size={14} />
              {hour.toString().padStart(2, '0')}:00
            </div>
            {DAYS.map((_, dayIndex) => (
              <CellContent
                key={`${dayIndex}-${hour}`}
                dayIndex={dayIndex}
                hour={hour}
                styles={styles}
                getSchedulesForCell={getSchedulesForCell}
                openAddModal={openAddModal}
                animes={animes}
                onDelete={onDelete}
                onToggle={onToggle}
                onEdit={onEdit}
              />
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

const AddScheduleModal = ({
  styles, isMobile, editing, selectedCell, formData, setFormData, errorMsg, animes, onAdd, onClose
}) => {
  const { t } = useI18n();
  const DAYS = getDayNames(t);
  const [isPrimaryHovered, setIsPrimaryHovered] = useState(false);
  const [isSecondaryHovered, setIsSecondaryHovered] = useState(false);
  const [isSelectFocused, setIsSelectFocused] = useState(false);
  const [isMinuteFocused, setIsMinuteFocused] = useState(false);
  const containerRef = useModal(onClose);

  const selectedDayName = selectedCell ? DAYS[selectedCell.day] : '';
  const selectedHourFormatted = selectedCell
    ? `${selectedCell.hour.toString().padStart(2, '0')}:${formData.minute || '00'}`
    : '';

  return (
    <div style={styles.modal} onClick={onClose}>
      <div style={styles.modalContent} ref={containerRef} role="dialog" aria-modal="true" aria-labelledby="add-schedule-title" onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <h2 id="add-schedule-title" style={styles.modalTitle}>{editing ? t('schedule.editTitle') : t('schedule.addTitle')}</h2>
          <p style={styles.modalSubtitle}>
            {editing
              ? t('schedule.at', { day: DAYS[Number(formData.day) || 0], time: `${String(formData.hour ?? '0').padStart(2, '0')}:${formData.minute || '00'}` })
              : t('schedule.at', { day: selectedDayName, time: selectedHourFormatted })}
            <span style={styles.notificationBadge}>
              <Bell size={12} />
              {t('schedule.notificationOn')}
            </span>
          </p>
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label}>
            <CalendarIcon size={16} style={{ display: 'inline', marginRight: '0.5rem', verticalAlign: 'middle' }} />
            {t('schedule.selectAnime')}
          </label>
          <select
            value={formData.animeId}
            onChange={(e) => setFormData({ ...formData, animeId: e.target.value })}
            style={{
              ...styles.select,
              ...(isSelectFocused ? styles.selectFocus : {})
            }}
            onFocus={() => setIsSelectFocused(true)}
            onBlur={() => setIsSelectFocused(false)}
            autoFocus
          >
            <option value="">{t('schedule.selectAnimeOption')}</option>
            {animes
              .filter(a => !a.estado || ['viendo', 'watching', 'en progreso', 'airing'].includes(a.estado.toLowerCase()))
              .map(anime => (
                <option key={anime.id} value={anime.id}>
                  {anime.nombre}
                </option>
              ))
            }
          </select>
        </div>

        {editing && (
          <>
            <div style={styles.formGroup}>
              <label style={styles.label}>
                <CalendarIcon size={16} style={{ display: 'inline', marginRight: '0.5rem', verticalAlign: 'middle' }} />
                {t('schedule.day')}
              </label>
              <select
                value={formData.day}
                onChange={(e) => setFormData({ ...formData, day: e.target.value })}
                style={styles.select}
              >
                {DAYS.map((day, index) => (
                  <option key={day} value={index}>{day}</option>
                ))}
              </select>
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label}>
                <Clock size={16} style={{ display: 'inline', marginRight: '0.5rem', verticalAlign: 'middle' }} />
                {t('schedule.hour')}
              </label>
              <select
                value={formData.hour}
                onChange={(e) => setFormData({ ...formData, hour: e.target.value })}
                style={styles.select}
              >
                {HOURS.map((hour) => (
                  <option key={hour} value={hour}>{hour.toString().padStart(2, '0')}:00</option>
                ))}
              </select>
            </div>
          </>
        )}

        <div style={styles.formGroup}>
          <label style={styles.label}>
            <Clock size={16} style={{ display: 'inline', marginRight: '0.5rem', verticalAlign: 'middle' }} />
            {t('schedule.minutes')}
          </label>
          <select
            value={formData.minute}
            onChange={(e) => setFormData({ ...formData, minute: e.target.value })}
            style={{
              ...styles.select,
              ...(isMinuteFocused ? styles.selectFocus : {})
            }}
            onFocus={() => setIsMinuteFocused(true)}
            onBlur={() => setIsMinuteFocused(false)}
          >
            {MINUTES.map(min => (
              <option key={min} value={min}>:{min}</option>
            ))}
          </select>
        </div>

        {errorMsg && (
          <div role="alert" style={{
            background: 'var(--danger-bg)', color: 'var(--danger)', borderRadius: '0.5rem',
            padding: '0.75rem', marginBottom: '1rem', fontSize: '0.875rem', fontWeight: '500'
          }}>
            ⚠️ {errorMsg}
          </div>
        )}

        <div style={styles.buttonGroup}>
          <button
            onClick={onAdd}
            disabled={!formData.animeId}
            style={{
              ...styles.button,
              ...styles.primaryButton,
              ...(isPrimaryHovered && formData.animeId ? styles.primaryButtonHover : {}),
              ...((!formData.animeId) ? { opacity: 0.5, cursor: 'not-allowed' } : {})
            }}
            onMouseEnter={() => setIsPrimaryHovered(true)}
            onMouseLeave={() => setIsPrimaryHovered(false)}
          >
            {editing ? t('common.save') : t('schedule.add')}
          </button>
          <button
            onClick={onClose}
            style={{
              ...styles.button,
              ...styles.secondaryButton,
              ...(isSecondaryHovered ? styles.secondaryButtonHover : {})
            }}
            onMouseEnter={() => setIsSecondaryHovered(true)}
            onMouseLeave={() => setIsSecondaryHovered(false)}
          >
            {t('common.cancel')}
          </button>
        </div>

        {!isMobile && (
          <p style={styles.hint}>
            {t('schedule.hint', { enter: 'Enter', esc: 'Esc', action: editing ? t('schedule.hintSave') : t('schedule.hintAdd') })}
          </p>
        )}
      </div>
    </div>
  );
};

const ScheduleCalendar = ({ animes }) => {
  const { t } = useI18n();
  const [schedules, setSchedules] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [selectedCell, setSelectedCell] = useState(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [selectedDay, setSelectedDay] = useState(() => {
    const stored = readStoredDay();
    return stored !== null ? stored : getTodayIndex();
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [formData, setFormData] = useState({
    animeId: '',
    day: '',
    hour: '',
    minute: '00'
  });

  const styles = createStyles(isMobile);

  // Detectar cambios de tamaño de pantalla
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    loadSchedules();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Conserva el día elegido (mobile) para restaurarlo al recargar.
  useEffect(() => {
    writeStoredDay(selectedDay);
  }, [selectedDay]);

  const loadSchedules = async () => {
    try {
      const data = await scheduleAPI.getAll();
      if (Array.isArray(data)) {
        setSchedules(data);
      }
      setErrorMsg('');
    } catch (err) {
      console.error('Error al cargar horarios:', err);
      setErrorMsg(err.message || t('schedule.loadError'));
    }
  };

  const handleAddSchedule = async () => {
    if (!formData.animeId || selectedCell === null) return;
    setErrorMsg('');

    try {
      const scheduleData = {
        anime_id: parseInt(formData.animeId),
        day: editingScheduleId !== null ? parseInt(formData.day) : selectedCell.day,
        hour: editingScheduleId !== null ? parseInt(formData.hour) : selectedCell.hour,
        minute: parseInt(formData.minute),
        notification_enabled: editingScheduleId !== null
          ? Boolean(schedules.find((s) => s.id === editingScheduleId)?.notification_enabled ?? true)
          : true
      };

      if (editingScheduleId !== null) {
        const data = await scheduleAPI.update(editingScheduleId, scheduleData);
        setSchedules((prev) => prev.map((s) => (s.id === editingScheduleId ? data : s)));
      } else {
        const data = await scheduleAPI.create(scheduleData);
        setSchedules((prev) => [...prev, data]);
      }

      closeAddModal();
    } catch (err) {
      console.error('Error al guardar horario:', err);
      setErrorMsg(err.message || t('schedule.saveError'));
    }
  };

  const handleToggleSchedule = async (schedule) => {
    const nextValue = !schedule.notification_enabled;
    try {
      const updated = await scheduleAPI.update(schedule.id, { notification_enabled: nextValue });
      setSchedules((prev) => prev.map((s) => (
        s.id === schedule.id
          ? { ...s, notification_enabled: typeof updated?.notification_enabled === 'boolean' ? updated.notification_enabled : nextValue }
          : s
      )));
      setErrorMsg('');
    } catch (err) {
      console.error('Error al actualizar notificación del horario:', err);
      setErrorMsg(err.message || t('schedule.toggleError'));
    }
  };

  const handleDeleteSchedule = async (scheduleId) => {
    try {
      await scheduleAPI.delete(scheduleId);
      setSchedules(schedules.filter(s => s.id !== scheduleId));
      setErrorMsg('');
    } catch (err) {
      console.error('Error al eliminar horario:', err);
      setErrorMsg(err.message || t('schedule.deleteError'));
    }
  };

  const getSchedulesForCell = (dayIndex, hour) => {
    return schedules.filter(s => Number(s.day) === Number(dayIndex) && Number(s.hour) === Number(hour));
  };

  const openAddModal = (dayIndex, hour) => {
    setEditingScheduleId(null);
    setSelectedCell({ day: dayIndex, hour });
    setFormData((previous) => ({ ...previous, animeId: '', minute: '00' }));
    setShowAddModal(true);
  };

  const openEditModal = (schedule) => {
    setEditingScheduleId(schedule.id);
    setSelectedCell({ day: schedule.day, hour: schedule.hour });
    setFormData({
      animeId: String(schedule.anime_id),
      day: String(schedule.day),
      hour: String(schedule.hour),
      minute: String(schedule.minute ?? 0).padStart(2, '0')
    });
    setShowAddModal(true);
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    setEditingScheduleId(null);
    setSelectedCell(null);
    setFormData({ animeId: '', day: '', hour: '', minute: '00' });
    setErrorMsg('');
  };

  const navigateDay = (direction) => {
    setSelectedDay((prev) => {
      const newDay = prev + direction;
      if (newDay < 0) return 6;
      if (newDay > 6) return 0;
      return newDay;
    });
  };

  // Efecto para manejar la tecla Enter en el modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Enter' && showAddModal && formData.animeId && selectedCell !== null) {
        e.preventDefault();
        handleAddSchedule();
      } else if (e.key === 'Escape' && showAddModal) {
        closeAddModal();
      }
    };

    if (showAddModal) {
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAddModal, formData, selectedCell]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <Clock size={isMobile ? 32 : 40} color="var(--primary)" />
        <div style={{ flex: 1 }}>
          <h1 style={styles.title}>{t('schedule.title')}</h1>
          <p style={styles.subtitle}>
            {isMobile
              ? t('schedule.subtitleMobile')
              : t('schedule.subtitleDesktop')
            }
          </p>
        </div>
      </div>

      {errorMsg && !showAddModal && (
        <div role="alert" style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem',
          background: 'var(--danger-bg)', color: 'var(--danger)', borderRadius: '0.5rem',
          padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.875rem', fontWeight: '500',
          flexWrap: 'wrap'
        }}>
          <span>⚠️ {errorMsg}</span>
          <button
            type="button"
            onClick={() => loadSchedules()}
            style={{
              background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)',
              borderRadius: '0.375rem', padding: '0.375rem 0.75rem', cursor: 'pointer',
              fontSize: '0.8rem', fontWeight: '600'
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      )}

      {isMobile ? (
        <MobileCalendar
          styles={styles}
          animes={animes}
          selectedDay={selectedDay}
          navigateDay={navigateDay}
          getSchedulesForCell={getSchedulesForCell}
          openAddModal={openAddModal}
          onDelete={handleDeleteSchedule}
          onToggle={handleToggleSchedule}
          onEdit={openEditModal}
        />
      ) : (
        <DesktopCalendar
          styles={styles}
          animes={animes}
          getSchedulesForCell={getSchedulesForCell}
          openAddModal={openAddModal}
          onDelete={handleDeleteSchedule}
          onToggle={handleToggleSchedule}
          onEdit={openEditModal}
        />
      )}

      {showAddModal && (
        <AddScheduleModal
          styles={styles}
          isMobile={isMobile}
          editing={editingScheduleId !== null}
          selectedCell={selectedCell}
          formData={formData}
          setFormData={setFormData}
          errorMsg={errorMsg}
          animes={animes}
          onAdd={handleAddSchedule}
          onClose={closeAddModal}
        />
      )}
    </div>
  );
};

export default ScheduleCalendar;
