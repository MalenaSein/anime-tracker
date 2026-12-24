import React, { useState } from 'react';
import { Trash2, Edit2, Eye, EyeOff, X } from 'lucide-react';
import { authAPI } from '../services/api';

const ProfileModal = ({ show, user, onClose, onUsernameChanged, onAccountDeleted }) => {
  const [view, setView] = useState('menu'); // 'menu' | 'username' | 'delete'
  const [newUsername, setNewUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!show) return null;

  const isFirebaseUser = user?.authMethod === 'firebase';

  const reset = () => {
    setView('menu');
    setNewUsername('');
    setPassword('');
    setShowPassword(false);
    setError('');
    setSuccess('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleChangeUsername = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await authAPI.changeUsername(newUsername);
      // No sobreescribir el token de Firebase con el JWT legacy que devuelve el backend.
      localStorage.setItem('user', JSON.stringify({ ...user, username: data.user.username }));
      setSuccess('¡Nombre de usuario actualizado!');
      onUsernameChanged({ ...user, username: data.user.username });
      setTimeout(() => { reset(); onClose(); }, 1500);
    } catch (err) {
      setError(err.message || 'Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authAPI.deleteAccount(password);
      onAccountDeleted();
    } catch (err) {
      setError(err.message || 'Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const overlayStyle = {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 1000, padding: '1rem'
  };
  const modalStyle = {
    background: 'var(--surface)', borderRadius: '1rem', border: '1px solid var(--border)',
    padding: '2rem', width: '100%', maxWidth: '24rem',
    boxShadow: 'var(--shadow-md)'
  };
  const headerStyle = {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: '1.5rem'
  };
  const titleStyle = { color: 'var(--text-strong)', fontWeight: '700', fontSize: '1.25rem' };
  const closeBtn = {
    background: 'none', border: 'none', color: 'var(--text-muted)',
    cursor: 'pointer', padding: '0.25rem', display: 'flex'
  };
  const inputGroup = { display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' };
  const label = { fontSize: '0.875rem', fontWeight: '600', color: 'var(--text)' };
  const input = {
    width: '100%', border: '1px solid var(--border)', borderRadius: '0.5rem',
    padding: '0.75rem 1rem', fontSize: '1rem', background: 'var(--sunken)',
    color: 'var(--text-strong)', boxSizing: 'border-box'
  };
  const inputWithIcon = { ...input, paddingRight: '3rem' };
  const eyeBtn = {
    position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)',
    background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-subtle)',
    display: 'flex', alignItems: 'center'
  };
  const primaryBtn = {
    width: '100%', backgroundColor: loading ? 'var(--border-strong)' : 'var(--primary)',
    color: 'var(--on-primary)', padding: '0.75rem', borderRadius: '0.5rem',
    fontWeight: '600', border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
    fontSize: '0.95rem', marginBottom: '0.75rem'
  };
  const dangerBtn = {
    width: '100%', backgroundColor: loading ? 'var(--border-strong)' : 'var(--danger)',
    color: 'var(--on-primary)', padding: '0.75rem', borderRadius: '0.5rem',
    fontWeight: '600', border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
    fontSize: '0.95rem', marginBottom: '0.75rem'
  };
  const ghostBtn = {
    width: '100%', backgroundColor: 'transparent', color: 'var(--text-muted)',
    padding: '0.625rem', borderRadius: '0.5rem', fontWeight: '500',
    border: '1px solid var(--border)', cursor: 'pointer', fontSize: '0.875rem'
  };
  const menuBtnStyle = (danger = false) => ({
    width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem',
    padding: '1rem', background: 'var(--sunken)', border: '1px solid var(--border)',
    borderRadius: '0.75rem', cursor: 'pointer', color: danger ? 'var(--danger)' : 'var(--text)',
    fontSize: '0.95rem', fontWeight: '500', marginBottom: '0.75rem',
    transition: 'all 0.2s', textAlign: 'left'
  });
  const errorBox = {
    backgroundColor: 'var(--danger-bg)', border: '1px solid var(--danger-border)',
    color: 'var(--danger-text)', padding: '0.75rem', borderRadius: '0.5rem',
    fontSize: '0.875rem', marginBottom: '1rem'
  };
  const successBox = {
    backgroundColor: 'var(--success-bg)', border: '1px solid var(--success-border)',
    color: 'var(--success-text)', padding: '0.75rem', borderRadius: '0.5rem',
    fontSize: '0.875rem', marginBottom: '1rem', textAlign: 'center'
  };

  return (
    <div style={overlayStyle} onClick={handleClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>

        {/* MENÚ PRINCIPAL */}
        {view === 'menu' && (
          <>
            <div style={headerStyle}>
              <div>
                <div style={titleStyle}>Mi Perfil</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                  @{user.username}
                </div>
              </div>
              <button onClick={handleClose} style={closeBtn}><X size={20} /></button>
            </div>

            <button style={menuBtnStyle()} onClick={() => { setView('username'); setError(''); }}>
              <Edit2 size={18} style={{ color: 'var(--primary)' }} />
              <div>
                <div>Cambiar nombre de usuario</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Actual: @{user.username}</div>
              </div>
            </button>

            <button style={menuBtnStyle(true)} onClick={() => { setView('delete'); setError(''); }}>
              <Trash2 size={18} />
              <div>
                <div>Eliminar cuenta</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Esta acción no se puede deshacer</div>
              </div>
            </button>
          </>
        )}

        {/* CAMBIAR USERNAME */}
        {view === 'username' && (
          <>
            <div style={headerStyle}>
              <div style={titleStyle}>Cambiar Usuario</div>
              <button onClick={() => { setView('menu'); setError(''); setSuccess(''); }} style={closeBtn}>
                <X size={20} />
              </button>
            </div>

            {error && <div style={errorBox}>{error}</div>}
            {success && <div style={successBox}>{success}</div>}

            <form onSubmit={handleChangeUsername}>
              <div style={inputGroup}>
                <label style={label}>Nuevo nombre de usuario</label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  style={input}
                  placeholder={user.username}
                  required
                  minLength={3}
                  autoFocus
                  onFocus={(e) => e.target.style.borderColor = 'var(--primary)'}
                  onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                />
              </div>

              <button type="submit" disabled={loading} style={primaryBtn}>
                {loading ? 'Guardando...' : 'Guardar cambio'}
              </button>
              <button type="button" onClick={() => { setView('menu'); setError(''); }} style={ghostBtn}>
                Cancelar
              </button>
            </form>
          </>
        )}

        {/* ELIMINAR CUENTA */}
        {view === 'delete' && (
          <>
            <div style={headerStyle}>
              <div style={{ ...titleStyle, color: 'var(--danger)' }}>Eliminar Cuenta</div>
              <button onClick={() => { setView('menu'); setError(''); }} style={closeBtn}>
                <X size={20} />
              </button>
            </div>

            <div style={{
              background: 'var(--danger-bg)', border: '1px solid var(--danger-bg)', borderRadius: '0.5rem',
              padding: '0.75rem', marginBottom: '1rem', color: 'var(--danger-text)', fontSize: '0.875rem',
              lineHeight: '1.5'
            }}>
              ⚠️ <strong>Atención:</strong> Esta acción eliminará permanentemente tu cuenta
              {isFirebaseUser ? ' de Firebase' : ''} y todos tus animes. No se puede deshacer.
            </div>

            {error && <div style={errorBox}>{error}</div>}

            <form onSubmit={handleDeleteAccount}>
              {!isFirebaseUser && (
                <div style={inputGroup}>
                  <label style={label}>Ingresá tu contraseña para confirmar</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      style={inputWithIcon}
                      placeholder="••••••••"
                      required
                      autoFocus
                      onFocus={(e) => e.target.style.borderColor = 'var(--danger)'}
                      onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} style={eyeBtn} tabIndex={-1}>
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              {isFirebaseUser && (
                <div style={{ ...inputGroup, color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: '1.5' }}>
                  Tu sesión ya está verificada. Al confirmar, se borrarán también tus datos de Firebase.
                </div>
              )}

              <button type="submit" disabled={loading} style={dangerBtn}>
                {loading ? 'Eliminando...' : '🗑️ Sí, eliminar mi cuenta'}
              </button>
              <button type="button" onClick={() => { setView('menu'); setError(''); setPassword(''); }} style={ghostBtn}>
                Cancelar
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default ProfileModal;