import React from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n';
import useModal from '../hooks/useModal';
import PostReactions from './PostReactions';

const ImageViewer = ({ post, onClose, onReact, reacting = false }) => {
  const { t, formatDateTime } = useI18n();
  const containerRef = useModal(onClose);
  const timeLabel = post.created_at ? formatDateTime(new Date(post.created_at)) : '';

  return (
    <div
      className="wa-image-viewer-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={containerRef}
        className="wa-image-viewer"
        role="dialog"
        aria-modal="true"
        aria-label={t('friends.imageViewer')}
      >
        <div className="wa-image-viewer-header">
          <div className="wa-image-viewer-meta">
            <span className="wa-image-viewer-user">{post.username || t('friends.user')}</span>
            {timeLabel && <span className="wa-image-viewer-time">{timeLabel}</span>}
          </div>
          <button
            type="button"
            className="wa-image-viewer-close"
            aria-label={t('friends.closeImage')}
            onClick={onClose}
            autoFocus
          >
            <X size={20} />
          </button>
        </div>
        <div className="wa-image-viewer-stage">
          <img src={post.image_url} alt={t('friends.postImageAlt')} />
        </div>
        <div className="wa-image-viewer-footer">
          <PostReactions
            reactions={post.reactions}
            myReaction={post.my_reaction}
            disabled={reacting}
            onReact={onReact}
          />
        </div>
      </div>
    </div>
  );
};

export default ImageViewer;
