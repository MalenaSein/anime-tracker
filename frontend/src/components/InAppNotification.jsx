import React, { useState } from 'react';
import { useI18n } from '../i18n';

const InAppNotificationAvatar = ({ icon }) => {
  const fallbackIcon = `${process.env.PUBLIC_URL || ''}/icons/icon-192x192.png`;
  const [useFallback, setUseFallback] = useState(false);
  const src = icon && !useFallback ? icon : fallbackIcon;

  return (
    <span className="in-app-notification-avatar">
      <img
        src={src}
        alt=""
        onError={(event) => {
          if (icon && !useFallback) {
            setUseFallback(true);
          } else {
            event.currentTarget.style.display = 'none';
          }
        }}
      />
    </span>
  );
};

const InAppNotification = ({ notification, onDismiss, onOpen }) => {
  const { t } = useI18n();

  return (
    <div className="in-app-notification" role="status">
      <div className="in-app-notification-content">
        <InAppNotificationAvatar
          key={notification.icon || 'fallback'}
          icon={notification.icon}
        />
        <div className="in-app-notification-text">
          <div className="in-app-notification-title">{notification.title}</div>
          <div className="in-app-notification-body">{notification.body}</div>
        </div>
      </div>
      <div className="in-app-notification-actions">
        <button type="button" className="btn-details-secondary" onClick={onDismiss}>
          {t('common.close')}
        </button>
        <button type="button" className="btn-details-primary" onClick={onOpen}>
          {t('common.view')}
        </button>
      </div>
    </div>
  );
};

export default InAppNotification;
