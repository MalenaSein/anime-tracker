import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Smile } from 'lucide-react';
import { useI18n } from '../i18n';
import useModal from '../hooks/useModal';
import { REACTION_OPTIONS } from '../utils/reactions';

const PostReactions = ({ reactions = {}, myReaction = null, disabled = false, onReact }) => {
  const { t } = useI18n();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerStyle, setPickerStyle] = useState(null);
  const triggerRef = useRef(null);
  const pickerRef = useRef(null);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  const modalRef = useModal(closePicker, { enabled: pickerOpen });

  const setPickerNode = useCallback((node) => {
    modalRef.current = node;
    pickerRef.current = node;
  }, [modalRef]);

  useEffect(() => {
    if (!pickerOpen) return undefined;

    const handleOutside = (event) => {
      if (pickerRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return;
      closePicker();
    };
    const handleViewportChange = () => closePicker();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [pickerOpen, closePicker]);

  useLayoutEffect(() => {
    if (!pickerOpen) {
      setPickerStyle(null);
      return;
    }
    const isMobile = typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 640px)').matches;
    if (isMobile || !triggerRef.current) {
      setPickerStyle(null);
      return;
    }

    const rect = triggerRef.current.getBoundingClientRect();
    const pickerWidth = 304;
    const pickerHeight = 60;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - pickerWidth - 8));
    const top = rect.top >= pickerHeight + 12
      ? rect.top - pickerHeight - 8
      : Math.min(rect.bottom + 8, window.innerHeight - pickerHeight - 8);
    setPickerStyle({ left: `${left}px`, top: `${Math.max(8, top)}px` });
  }, [pickerOpen]);

  const reactionName = (key) => t(`friends.reactions.${key}`);
  const visibleReactions = REACTION_OPTIONS.filter((option) => Number(reactions[option.key]) > 0);

  const selectReaction = (key) => {
    if (disabled || !onReact) return;
    setPickerOpen(false);
    onReact(key === myReaction ? null : key);
  };

  return (
    <div className="wa-club-post-reactions">
      {visibleReactions.map((option) => {
        const active = myReaction === option.key;
        const name = reactionName(option.key);
        return (
          <button
            key={option.key}
            type="button"
            className={`wa-reaction-chip ${active ? 'is-mine' : ''}`}
            aria-pressed={active}
            aria-label={active
              ? t('friends.removeReaction', { reaction: name })
              : t('friends.addReaction', { reaction: name })}
            title={name}
            disabled={disabled}
            onClick={() => selectReaction(option.key)}
          >
            <span className="wa-reaction-emoji" aria-hidden="true">{option.emoji}</span>
            <span className="wa-reaction-count">{reactions[option.key]}</span>
          </button>
        );
      })}
      <button
        ref={triggerRef}
        type="button"
        className="wa-reaction-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={pickerOpen}
        aria-label={t('friends.react')}
        disabled={disabled}
        onClick={() => setPickerOpen((open) => !open)}
      >
        <Smile size={16} />
        <span>{t('friends.react')}</span>
      </button>

      {pickerOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={setPickerNode}
          className="wa-reaction-picker"
          style={pickerStyle || undefined}
          role="dialog"
          aria-label={t('friends.reactionPicker')}
        >
          {REACTION_OPTIONS.map((option) => {
            const active = myReaction === option.key;
            const name = reactionName(option.key);
            return (
              <button
                key={option.key}
                type="button"
                className={`wa-reaction-picker-option ${active ? 'is-mine' : ''}`}
                aria-label={active
                  ? t('friends.removeReaction', { reaction: name })
                  : t('friends.addReaction', { reaction: name })}
                aria-pressed={active}
                title={name}
                onClick={() => selectReaction(option.key)}
              >
                <span aria-hidden="true">{option.emoji}</span>
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};

export default PostReactions;
