import React, { useState } from 'react';
import { Upload, X, FileJson } from 'lucide-react';
import { parseList } from '../utils/importParser';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const ImportAnimeModal = ({ show, onClose, onImport }) => {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const reset = () => {
    setText('');
    setFileName('');
    setError('');
    setResult(null);
    setReplaceExisting(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const containerRef = useModal(handleClose, { enabled: show });

  if (!show) return null;

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
      setError('');
      setResult(null);
    } catch {
      setError(t('import.readError'));
    }
  };

  const handleImport = async () => {
    setError('');
    setResult(null);
    setImporting(true);

    try {
      const list = parseList(text);
      const summary = await onImport(list, { replace: replaceExisting });
      setResult(summary);
      setReplaceExisting(false);
    } catch (err) {
      setError(err.message || t('import.importError'));
    } finally {
      setImporting(false);
    }
  };

  const styles = {
    overlay: {
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: '1rem'
    },
    modal: {
      background: 'var(--surface)', borderRadius: '0.75rem', border: '1px solid var(--border)',
      padding: '1.5rem', width: '100%', maxWidth: '36rem', maxHeight: '90vh',
      overflowY: 'auto', boxShadow: 'var(--shadow-md)'
    },
    header: {
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      marginBottom: '1rem'
    },
    title: { color: 'var(--text-strong)', fontSize: '1.25rem', fontWeight: '700', margin: 0 },
    closeButton: {
      background: 'none', border: 'none', color: 'var(--text-muted)',
      cursor: 'pointer', display: 'flex', padding: '0.25rem'
    },
    label: {
      display: 'block', color: 'var(--text)', fontSize: '0.875rem',
      fontWeight: '600', marginBottom: '0.5rem'
    },
    textarea: {
      width: '100%', minHeight: '12rem', boxSizing: 'border-box',
      background: 'var(--sunken)', color: 'var(--text)', border: '1px solid var(--border)',
      borderRadius: '0.5rem', padding: '0.75rem', fontSize: '0.8rem',
      fontFamily: 'monospace', resize: 'vertical'
    },
    fileRow: {
      display: 'flex', alignItems: 'center', gap: '0.75rem',
      flexWrap: 'wrap', marginBottom: '1rem'
    },
    fileLabel: {
      display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
      background: 'var(--surface-2)', color: 'var(--text)', padding: '0.5rem 0.75rem',
      borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '500'
    },
    fileName: { color: 'var(--text-muted)', fontSize: '0.8rem' },
    hint: { color: 'var(--text-subtle)', fontSize: '0.78rem', lineHeight: '1.5', marginTop: '0.5rem' },
    replaceRow: {
      display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
      marginTop: '0.9rem', padding: '0.75rem', background: 'var(--sunken)',
      border: '1px solid var(--danger-bg)', borderRadius: '0.5rem',
      color: 'var(--danger-text)', fontSize: '0.82rem', lineHeight: '1.5'
    },
    error: {
      background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)',
      padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.85rem', marginTop: '0.75rem'
    },
    success: {
      background: 'var(--success-bg)', border: '1px solid var(--success-border)', color: 'var(--success-text)',
      padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.85rem', marginTop: '0.75rem'
    },
    actions: { display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap' },
    primary: {
      flex: 1, minWidth: '10rem', background: importing ? 'var(--border-strong)' : 'var(--primary)',
      color: 'var(--on-primary)', border: 'none', borderRadius: '0.5rem', padding: '0.75rem',
      fontWeight: '600', cursor: importing ? 'not-allowed' : 'pointer'
    },
    secondary: {
      flex: 1, minWidth: '8rem', background: 'transparent', color: 'var(--text-muted)',
      border: '1px solid var(--border)', borderRadius: '0.5rem', padding: '0.75rem',
      fontWeight: '500', cursor: 'pointer'
    }
  };

  return (
    <div style={styles.overlay} onClick={handleClose}>
      <div
        ref={containerRef}
        style={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-anime-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div style={styles.header}>
          <h2 id="import-anime-title" style={styles.title}>{t('import.title')}</h2>
          <button onClick={handleClose} style={styles.closeButton} aria-label={t('common.close')}><X size={20} /></button>
        </div>

        <div style={styles.fileRow}>
          <label style={styles.fileLabel}>
            <FileJson size={16} /> {t('import.chooseFile')}
            <input type="file" accept=".json,.tsv,.txt,application/json,text/tab-separated-values,text/plain" onChange={handleFile} style={{ display: 'none' }} />
          </label>
          {fileName && <span style={styles.fileName}>{fileName}</span>}
        </div>

        <label htmlFor="import-anime-text" style={styles.label}>{t('import.pasteLabel')}</label>
        <textarea
          id="import-anime-text"
          value={text}
          onChange={(event) => { setText(event.target.value); setError(''); setResult(null); }}
          style={styles.textarea}
          placeholder={t('import.placeholder')}
          spellCheck={false}
        />

        <p style={styles.hint}>
          {t('import.hint')}
        </p>

        <label style={styles.replaceRow}>
          <input
            type="checkbox"
            checked={replaceExisting}
            onChange={(event) => setReplaceExisting(event.target.checked)}
            style={{ marginTop: '0.2rem' }}
          />
          <span>
            <strong>{t('import.replaceTitle')}</strong> {t('import.replaceText')}
          </span>
        </label>

        {error && <div role="alert" style={styles.error}>{error}</div>}
        {result && (
          <>
            <div role="status" style={styles.success}>
              {t('import.summaryImported', { count: result.imported })}
              {' · '}
              {t('import.summaryCoversUpdated', { count: result.updated || 0 })}
              {result.coversUpdated ? ` · ${t('import.summaryCoversFixed', { count: result.coversUpdated })}` : ''}
              {result.deleted ? ` · ${t('import.summaryDeleted', { count: result.deleted })}` : ''}
              {' · '}
              {t('import.summarySkipped', { count: result.skipped })}
              {' · '}
              {t('import.summaryFailed', { count: result.failed })}
              {result.coversRemaining ? ` · ${t('import.summaryNoCover', { count: result.coversRemaining })}` : ''}
            </div>
            {Array.isArray(result.errors) && result.errors.length > 0 && (
              <div style={styles.error}>
                {result.errors.slice(0, 5).map((item, index) => (
                  <div key={index}>
                    {item.nombre ? `${item.nombre}: ` : ''}{item.error}
                  </div>
                ))}
                {result.errors.length > 5 && (
                  <div>{t('import.moreErrors', { count: result.errors.length - 5 })}</div>
                )}
              </div>
            )}
          </>
        )}

        <div style={styles.actions}>
          <button onClick={handleClose} style={styles.secondary}>{t('common.close')}</button>
          <button onClick={handleImport} disabled={importing || !text.trim()} style={styles.primary}>
            <Upload size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            {importing ? t('import.importing') : t('import.submit')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImportAnimeModal;