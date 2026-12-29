import React, { useState } from 'react';
import { User } from 'lucide-react';
import { useI18n } from '../i18n';
import PostReactions from './PostReactions';

const ClubPostCard = ({ post, timeLabel, onReact, onOpenImage, reacting = false }) => {
  const { t } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <li className="wa-club-feed-item">
      <div className="wa-club-feed-user">
        <span className="wa-avatar" style={{ width: 32, height: 32 }}>
          {post.avatar_url ? (
            <img
              src={post.avatar_url}
              alt={post.username || t('friends.user')}
              onError={(event) => { event.currentTarget.style.display = 'none'; }}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <User size={18} />
          )}
        </span>
        <div className="wa-club-feed-user-info">
          <div className="wa-club-feed-user-name">{post.username || t('friends.user')}</div>
          <div className="wa-club-feed-time">{timeLabel}</div>
        </div>
      </div>

      {post.content && <div className="wa-club-feed-content">{post.content}</div>}

      {post.image_url && (
        <div className="wa-club-post-media">
          {imageFailed ? (
            <div className="wa-club-post-image-error" role="alert">
              {t('friends.imageLoadError')}
            </div>
          ) : (
            <button
              type="button"
              className="wa-club-post-image-btn"
              aria-label={t('friends.openImage')}
              onClick={() => onOpenImage?.(post.id)}
            >
              <img
                className="wa-club-feed-image"
                src={post.image_url}
                alt={t('friends.postImageAlt')}
                loading="lazy"
                decoding="async"
                onError={() => setImageFailed(true)}
              />
            </button>
          )}
        </div>
      )}

      <PostReactions
        reactions={post.reactions}
        myReaction={post.my_reaction}
        disabled={reacting}
        onReact={onReact}
      />
    </li>
  );
};

export default ClubPostCard;
